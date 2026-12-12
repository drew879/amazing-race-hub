import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Points,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from 'three'
import landUrl from './land.png'

export type GlobePoint = { lat: number; lon: number }
export type GlobeMode = 'intro' | 'race' | 'finish'

export type GlobePalette = {
  sphere: string
  rim: string
  sphereAlpha: number
  dots: string
  dotsAlpha: number
  halo: string
  haloAlpha: number
  route: string
  routePast: string
  marker: string
}

export const palettes: Record<'light' | 'dark', GlobePalette> = {
  dark: {
    sphere: '#141a40',
    rim: '#4a60d6',
    sphereAlpha: 0.9,
    dots: '#8da4ff',
    dotsAlpha: 0.95,
    halo: '#5472e4',
    haloAlpha: 0.55,
    route: '#ffc53d',
    routePast: '#ffc53d',
    marker: '#ffffff',
  },
  light: {
    sphere: '#f3f5ff',
    rim: '#aebdff',
    sphereAlpha: 0.94,
    dots: '#3e63dd',
    dotsAlpha: 0.9,
    halo: '#8da4ef',
    haloAlpha: 0.5,
    route: '#f76b15',
    routePast: '#f76b15',
    marker: '#1f2d5c',
  },
}

const RAD = Math.PI / 180
const FOV = 30
const ARC_SEGMENTS = 72
const ARC_RADIAL = 6
const HALF = Math.tan((FOV / 2) * RAD)
/** Seconds the finish line stays centred before the globe starts to turn. */
const FINISH_HOLD = 5

/** Unit vector for a latitude and longitude. North is +y, and east sits to the right of longitude 0. */
function toVec(lat: number, lon: number, out = new Vector3()) {
  const phi = lat * RAD
  const lam = lon * RAD
  return out.set(Math.cos(phi) * Math.sin(lam), Math.sin(phi), Math.cos(phi) * Math.cos(lam))
}

function slerp(a: Vector3, b: Vector3, t: number, out = new Vector3()) {
  const dot = Math.min(1, Math.max(-1, a.dot(b)))
  const omega = Math.acos(dot)
  if (omega < 1e-5) return out.copy(b)
  const s = Math.sin(omega)
  const wa = Math.sin((1 - t) * omega) / s
  const wb = Math.sin(t * omega) / s
  return out.set(a.x * wa + b.x * wb, a.y * wa + b.y * wb, a.z * wa + b.z * wb)
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

async function landDots(step: number): Promise<Float32Array> {
  const img = new Image()
  img.src = landUrl
  await img.decode()
  const c = document.createElement('canvas')
  c.width = img.naturalWidth
  c.height = img.naturalHeight
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(img, 0, 0)
  const px = g.getImageData(0, 0, c.width, c.height).data
  const out: number[] = []
  const v = new Vector3()
  let row = 0
  // Rows of latitude, with fewer dots toward the poles, so the spacing stays even over the whole sphere.
  for (let lat = -84; lat <= 84; lat += step, row++) {
    const count = Math.max(1, Math.round((360 * Math.cos(lat * RAD)) / step))
    for (let j = 0; j < count; j++) {
      const lon = -180 + ((j + (row % 2 ? 0.5 : 0)) * 360) / count
      const x = Math.min(c.width - 1, Math.floor(((lon + 180) / 360) * c.width))
      const y = Math.min(c.height - 1, Math.floor(((90 - lat) / 180) * c.height))
      if (px[(y * c.width + x) * 4] > 127) {
        toVec(lat, lon, v)
        out.push(v.x, v.y, v.z)
      }
    }
  }
  return new Float32Array(out)
}

function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.22, 'rgba(255,255,255,0.9)')
  grad.addColorStop(0.5, 'rgba(255,255,255,0.25)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return new CanvasTexture(c)
}

type Arc = { mesh: Mesh<TubeGeometry, MeshBasicMaterial>; curve: CatmullRomCurve3 } | null
type Marker = { group: Group; dot: Mesh; ring: Mesh<RingGeometry, MeshBasicMaterial> }

/**
 * The replay globe. It is driven by a playhead: whole numbers are stops (0 is the starting line),
 * and the fraction between two stops is how far the teams have flown along that leg.
 */
export class GlobeScene {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(FOV, 1, 0.1, 20)
  private observer: ResizeObserver
  private frame = 0
  private last = 0
  private time = 0
  private disposed = false

  private stops: Vector3[]
  private views: Vector3[]
  private arcs: Arc[] = []
  private markers: Marker[] = []
  private head: Sprite
  private dots: Points<BufferGeometry, ShaderMaterial> | null = null
  private sphereMat: ShaderMaterial
  private haloMat: ShaderMaterial
  private dotsMat: ShaderMaterial
  private routeColor = new Color()
  private routePastColor = new Color()

  private playhead = 0
  private mode: GlobeMode = 'intro'
  private spinAngle = 0
  private modeTime = 0
  private calm = false
  private camDir = new Vector3(0, 0, 1)
  private camDist = 5
  private started = false
  private w = 1
  private h = 1
  /** Where the globe should sit on the canvas, in CSS pixels: its centre, and the side of the square it fills. */
  private target = { cx: 0, cy: 0, size: 0 }
  private view = { cx: 0, cy: 0, size: 0 }

  constructor(
    private canvas: HTMLCanvasElement,
    points: GlobePoint[],
    palette: GlobePalette,
    opts: { calm?: boolean } = {},
  ) {
    this.calm = !!opts.calm
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))

    this.stops = points.map((p) => toVec(p.lat, p.lon))
    // The camera looks straight down on each stop, so the city sits in the middle of the globe.
    this.views = points.map((p) => toVec(Math.max(-72, Math.min(72, p.lat)), p.lon))

    const normalChunk = /* glsl */ `
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`

    this.sphereMat = new ShaderMaterial({
      transparent: true,
      uniforms: { uBase: { value: new Color() }, uRim: { value: new Color() }, uAlpha: { value: 1 } },
      vertexShader: normalChunk,
      fragmentShader: /* glsl */ `
        uniform vec3 uBase;
        uniform vec3 uRim;
        uniform float uAlpha;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          float f = pow(1.0 - max(dot(vN, vV), 0.0), 2.6);
          float l = dot(vN, normalize(vec3(-0.45, 0.6, 0.66))) * 0.5 + 0.5;
          vec3 col = mix(uBase, uRim, f * 0.9) * mix(0.82, 1.1, l);
          gl_FragColor = vec4(col, uAlpha);
        }`,
    })
    this.scene.add(new Mesh(new SphereGeometry(1, 72, 48), this.sphereMat))

    this.haloMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: BackSide,
      uniforms: { uColor: { value: new Color() }, uAlpha: { value: 1 } },
      vertexShader: normalChunk,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uAlpha;
        varying vec3 vN;
        void main() {
          float f = pow(clamp(-vN.z / 0.53, 0.0, 1.0), 2.4);
          gl_FragColor = vec4(uColor, f * uAlpha);
        }`,
    })
    const halo = new Mesh(new SphereGeometry(1.18, 64, 40), this.haloMat)
    // Everything here is see-through to some degree, so the draw order is fixed by hand:
    // globe, glow, land, route, markers. Left to itself the renderer sorts by each shape's
    // own centre, which puts the land behind the globe from some angles.
    halo.renderOrder = 1
    this.scene.add(halo)

    this.dotsMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uColor: { value: new Color() }, uAlpha: { value: 1 }, uSize: { value: 0.0125 }, uPx: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float uSize;
        uniform float uPx;
        varying float vFacing;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vFacing = dot(normalize(normalMatrix * position), normalize(-mv.xyz));
          gl_PointSize = max(1.5, uSize * uPx / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uAlpha;
        varying float vFacing;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.34, d) * uAlpha * mix(0.3, 1.0, smoothstep(0.0, 0.45, vFacing));
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor, a);
        }`,
    })

    // Route arcs, one per leg. A leg that stays in the same city has no arc.
    for (let i = 0; i < this.stops.length - 1; i++) {
      const a = this.stops[i]
      const b = this.stops[i + 1]
      const angle = a.angleTo(b)
      if (angle < 0.004) {
        this.arcs.push(null)
        continue
      }
      const lift = Math.min(0.4, 0.012 + angle * 0.2)
      const pts: Vector3[] = []
      for (let k = 0; k <= 48; k++) {
        const t = k / 48
        pts.push(slerp(a, b, t).multiplyScalar(1.004 + lift * Math.sin(Math.PI * t)))
      }
      const curve = new CatmullRomCurve3(pts)
      const mesh = new Mesh(
        new TubeGeometry(curve, ARC_SEGMENTS, 0.0058, ARC_RADIAL, false),
        new MeshBasicMaterial({ transparent: true }),
      )
      mesh.geometry.setDrawRange(0, 0)
      mesh.renderOrder = 3
      this.scene.add(mesh)
      this.arcs.push({ mesh, curve })
    }

    const dotGeo = new SphereGeometry(0.0135, 16, 12)
    const ringGeo = new RingGeometry(0.02, 0.0265, 40)
    for (const s of this.stops) {
      const group = new Group()
      group.position.copy(s).multiplyScalar(1.004)
      group.lookAt(s.clone().multiplyScalar(2))
      const dot = new Mesh(dotGeo, new MeshBasicMaterial())
      const ring = new Mesh(ringGeo, new MeshBasicMaterial({ transparent: true, side: DoubleSide, depthWrite: false }))
      dot.renderOrder = 4
      ring.renderOrder = 4
      group.add(dot, ring)
      group.visible = false
      this.scene.add(group)
      this.markers.push({ group, dot, ring })
    }

    this.head = new Sprite(new SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false }))
    this.head.scale.setScalar(0.085)
    this.head.visible = false
    this.head.renderOrder = 5
    this.scene.add(this.head)

    this.setPalette(palette)
    this.camDir.copy(this.views[0])

    landDots(1.2)
      .then((positions) => {
        if (this.disposed) return
        const geo = new BufferGeometry()
        geo.setAttribute('position', new BufferAttribute(positions, 3))
        this.dots = new Points(geo, this.dotsMat)
        this.dots.scale.setScalar(1.002)
        this.dots.renderOrder = 2
        this.scene.add(this.dots)
      })
      .catch(() => {
        /* Without the land mask the globe still shows the route. */
      })

    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(canvas)
    this.resize()
    document.addEventListener('visibilitychange', this.onVisibility)
    this.frame = requestAnimationFrame(this.tick)
  }

  setPalette(p: GlobePalette) {
    this.sphereMat.uniforms.uBase.value.set(p.sphere)
    this.sphereMat.uniforms.uRim.value.set(p.rim)
    this.sphereMat.uniforms.uAlpha.value = p.sphereAlpha
    this.haloMat.uniforms.uColor.value.set(p.halo)
    this.haloMat.uniforms.uAlpha.value = p.haloAlpha
    this.dotsMat.uniforms.uColor.value.set(p.dots)
    this.dotsMat.uniforms.uAlpha.value = p.dotsAlpha
    this.routeColor.set(p.route)
    this.routePastColor.set(p.routePast)
    for (const m of this.markers) {
      ;(m.dot.material as MeshBasicMaterial).color.set(p.marker)
      m.ring.material.color.set(p.route)
    }
    this.head.material.color.set(p.route)
  }

  setPlayhead(p: number) {
    this.playhead = Math.min(this.stops.length - 1, Math.max(0, p))
  }

  /** The canvas covers the whole screen. This says which part of it the globe owns right now. */
  setFrame(cx: number, cy: number, size: number) {
    this.target = { cx, cy, size }
    if (!this.view.size) this.view = { ...this.target }
  }

  /**
   * 'intro' and 'finish' pull back to show the whole globe. Every mode keeps the current city in the
   * middle. Only the finish turns the globe, and only after holding on the finish line for a moment.
   */
  setMode(mode: GlobeMode) {
    if (mode === this.mode) return
    this.mode = mode
    this.modeTime = 0
    // Any turn left over from the finish must not carry into the race, or every city sits off-centre.
    this.spinAngle = 0
  }

  private onVisibility = () => {
    cancelAnimationFrame(this.frame)
    if (!document.hidden && !this.disposed) {
      this.last = 0
      this.frame = requestAnimationFrame(this.tick)
    }
  }

  private resize() {
    const w = this.canvas.clientWidth
    const h = this.canvas.clientHeight
    if (!w || !h) return
    this.w = w
    this.h = h
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.dotsMat.uniforms.uPx.value = (h * this.renderer.getPixelRatio()) / (2 * HALF)
  }

  private tick = (now: number) => {
    if (this.disposed) return
    this.frame = requestAnimationFrame(this.tick)
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0.016
    this.last = now
    this.time += dt

    const p = this.playhead
    const i = Math.min(this.stops.length - 2, Math.floor(p))
    const t = clamp01(p - i)
    const from = this.views[i]
    const to = this.views[i + 1] ?? from
    const desired = slerp(from, to, smooth(t))
    const hop = this.stops[i].angleTo(this.stops[i + 1] ?? this.stops[i])

    // How much of the canvas the globe fills: closer at a stop, pulled back mid-flight on long hops.
    let fill = 1.16 - (0.1 + 0.36 * Math.min(1, hop / 2)) * Math.sin(Math.PI * t)
    this.modeTime += dt
    if (this.mode !== 'race') fill = this.mode === 'intro' ? 0.98 : 0.92
    if (this.mode === 'finish' && !this.calm && this.modeTime > FINISH_HOLD) this.spinAngle += dt * 0.12
    const sway = this.calm ? 0 : Math.sin(this.time * 0.45) * (this.mode === 'intro' ? 0.08 : 0.035)
    const yaw = this.spinAngle + sway
    if (yaw) desired.applyAxisAngle(Y, yaw)

    const k = this.started ? 1 - Math.exp(-dt * (this.calm ? 9 : 5.2)) : 1
    const kf = this.started ? 1 - Math.exp(-dt * 8) : 1
    this.started = true
    const v = this.view
    const g = this.target.size ? this.target : { cx: this.w / 2, cy: this.h / 2, size: Math.min(this.w, this.h) }
    v.cx += (g.cx - v.cx) * kf
    v.cy += (g.cy - v.cy) * kf
    v.size += (g.size - v.size) * kf
    // Distance at which the globe's diameter is `fill` times the side of its square.
    const dist = 1 / Math.sin(Math.atan((v.size * fill * HALF) / this.h))
    this.camera.setViewOffset(this.w, this.h, this.w / 2 - v.cx, this.h / 2 - v.cy, this.w, this.h)
    slerp(this.camDir, desired, k, this.camDir).normalize()
    this.camDist += (dist - this.camDist) * k
    this.camera.position.copy(this.camDir).multiplyScalar(this.camDist)
    this.camera.lookAt(0, 0, 0)

    for (let a = 0; a < this.arcs.length; a++) {
      const arc = this.arcs[a]
      if (!arc) continue
      const prog = clamp01(p - a)
      const segs = Math.round(smooth(prog) * ARC_SEGMENTS)
      arc.mesh.geometry.setDrawRange(0, segs * ARC_RADIAL * 6)
      arc.mesh.visible = segs > 0
      const live = prog < 1
      arc.mesh.material.color.copy(live ? this.routeColor : this.routePastColor)
      arc.mesh.material.opacity = live ? 1 : 0.6
    }

    const active = this.arcs[i]
    if (active && t > 0.001 && t < 0.999) {
      this.head.visible = true
      active.curve.getPoint(smooth(t), this.head.position)
      this.head.scale.setScalar(0.075 + Math.sin(this.time * 9) * 0.008)
    } else this.head.visible = false

    const settled = Math.abs(p - Math.round(p)) < 0.02 ? Math.round(p) : -1
    for (let s = 0; s < this.markers.length; s++) {
      const m = this.markers[s]
      const grow = s === 0 ? 1 : clamp01((p - (s - 0.06)) / 0.06)
      m.group.visible = grow > 0
      m.dot.scale.setScalar(grow * (s === settled ? 1.25 : 0.85))
      if (s === settled && !this.spinAngle) {
        const phase = (this.time * 0.75) % 1
        m.ring.visible = true
        m.ring.scale.setScalar(1 + phase * 2.4)
        m.ring.material.opacity = (1 - phase) * 0.9
      } else m.ring.visible = false
    }

    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.frame)
    this.observer.disconnect()
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.scene.traverse((o) => {
      const m = o as Mesh
      m.geometry?.dispose?.()
      const mat = m.material as { dispose?: () => void; map?: { dispose: () => void } } | undefined
      mat?.map?.dispose()
      mat?.dispose?.()
    })
    this.renderer.dispose()
  }
}

const Y = new Vector3(0, 1, 0)
