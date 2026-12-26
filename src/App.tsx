import { Suspense, lazy, useEffect } from 'react'
import { Theme } from '@radix-ui/themes'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { useSystemAppearance } from './lib/appearance'
import { useRoute } from './lib/router'
import { SeenProvider } from './lib/seen'
import { Backdrop } from './components/Backdrop'
import { Home } from './pages/Home'
import { SeasonPage } from './pages/Season'

// The animation picker is a side room, so it stays out of the first page load.
const Lab = lazy(() => import('./replay/Lab'))

export function App() {
  const appearance = useSystemAppearance()
  const route = useRoute()
  const inSeason = route.name !== 'home'

  useEffect(() => {
    document.documentElement.style.overflow = inSeason ? 'hidden' : ''
  }, [inSeason])

  return (
    <Theme
      accentColor="indigo"
      grayColor="auto"
      radius="medium"
      scaling="100%"
      panelBackground="translucent"
      appearance={appearance}
    >
      <MotionConfig reducedMotion="user">
        <SeenProvider>
          <Backdrop />
          {/* The table stays mounted under a season page, so it keeps its scroll position. */}
          <div className="home-layer" inert={inSeason} data-covered={inSeason}>
            <Home />
          </div>
          <AnimatePresence>
            {route.name === 'season' && (
              <motion.div
                key={route.n}
                className="season-layer"
                initial={{ opacity: 0, scale: 1.04 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.03 }}
                transition={{ duration: 0.32, ease: [0.2, 0.7, 0.2, 1] }}
              >
                <SeasonPage n={route.n} replay={route.replay} />
              </motion.div>
            )}
            {route.name === 'lab' && (
              <motion.div
                key="lab"
                className="season-layer"
                initial={{ opacity: 0, scale: 1.04 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.03 }}
                transition={{ duration: 0.32, ease: [0.2, 0.7, 0.2, 1] }}
              >
                <Suspense fallback={null}>
                  <Lab />
                </Suspense>
              </motion.div>
            )}
          </AnimatePresence>
        </SeenProvider>
      </MotionConfig>
    </Theme>
  )
}
