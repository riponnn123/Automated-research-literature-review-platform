import React, { ReactNode, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from 'framer-motion'
import { Button } from '@/components/ui/button'
import {
  MagnifyingGlassIcon,
  ChatBubbleLeftRightIcon,
  SparklesIcon,
  BoltIcon,
  ShieldCheckIcon,
  ArrowRightIcon,
} from '@heroicons/react/24/outline'
import { healthApi } from '@/services/api'

const FEATURES = [
  {
    icon: MagnifyingGlassIcon,
    title: 'Intelligent Search',
    desc: 'Query millions of papers from PubMed and CORE with relevance ranking, year filters, and auto spell-correction.',
    gradient: 'from-blue-500 to-cyan-500',
    href: '/search',
  },
  {
    icon: ChatBubbleLeftRightIcon,
    title: 'AI Research Chat',
    desc: 'Ask natural-language questions about your paper collection. Powered by Groq (Llama 3.3) with citation-level answers.',
    gradient: 'from-violet-500 to-purple-500',
    href: '/chat',
  },
  {
    icon: BoltIcon,
    title: 'Vector Embeddings',
    desc: 'Semantic indexing with FAISS and sentence-transformers. Find conceptually related papers beyond keyword matches.',
    gradient: 'from-amber-500 to-orange-500',
    href: '/chat',
  },
  {
    icon: ShieldCheckIcon,
    title: 'Export & Analysis',
    desc: 'Download results as CSV, auto-generate keyword reports, and cross-reference which papers contain each keyword.',
    gradient: 'from-emerald-500 to-teal-500',
    href: '/search',
  },
]

const FADE_UP = {
  hidden: { opacity: 0, y: 24 },
  show:   { opacity: 1, y: 0 },
}

/* ── Mouse / gyro hook ────────────────────────────────────────────── */
function useParallaxPointer() {
  const rawX = useMotionValue(0.5)
  const rawY = useMotionValue(0.5)
  const x = useSpring(rawX, { stiffness: 30, damping: 22 })
  const y = useSpring(rawY, { stiffness: 30, damping: 22 })

  useEffect(() => {
    /* Desktop: mouse tracking */
    const onMouse = (e: MouseEvent) => {
      rawX.set(e.clientX / window.innerWidth)
      rawY.set(e.clientY / window.innerHeight)
    }
    window.addEventListener('mousemove', onMouse)

    /* Mobile: device orientation (gyro) */
    const onOrient = (e: DeviceOrientationEvent) => {
      const gRaw = Math.max(-40, Math.min(40, e.gamma ?? 0))
      const bRaw = Math.max(-40, Math.min(40, (e.beta ?? 40) - 40))
      rawX.set((gRaw + 40) / 80)
      rawY.set((bRaw + 40) / 80)
    }
    window.addEventListener('deviceorientation', onOrient)

    return () => {
      window.removeEventListener('mousemove', onMouse)
      window.removeEventListener('deviceorientation', onOrient)
    }
  }, [rawX, rawY])

  return { x, y }
}

/* ── 3-D tilt card ────────────────────────────────────────────────── */
function TiltCard({ children, href }: { children: ReactNode; href: string }) {
  const ref   = useRef<HTMLDivElement>(null)
  const rotX  = useMotionValue(0)
  const rotY  = useMotionValue(0)
  const sRotX = useSpring(rotX, { stiffness: 280, damping: 36 })
  const sRotY = useSpring(rotY, { stiffness: 280, damping: 36 })

  const onMove = (e: React.MouseEvent) => {
    if (!ref.current) return
    const { left, top, width, height } = ref.current.getBoundingClientRect()
    rotX.set(((e.clientY - top)  / height - 0.5) * -12)
    rotY.set(((e.clientX - left) / width  - 0.5) *  12)
  }
  const onLeave = () => { rotX.set(0); rotY.set(0) }

  return (
    <motion.div
      ref={ref}
      style={{ rotateX: sRotX, rotateY: sRotY, transformPerspective: 900 }}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      whileHover={{ scale: 1.02 }}
      transition={{ scale: { duration: 0.2 } }}
    >
      <Link to={href}>{children}</Link>
    </motion.div>
  )
}

/* ── Page ─────────────────────────────────────────────────────────── */
export function HomePage() {
  const [apiStatus, setApiStatus] = useState<'checking' | 'online' | 'offline'>('checking')
  const { x, y } = useParallaxPointer()

  /* Primary glow moves 60px in each direction */
  const glowX = useTransform(x, [0, 1], ['-60px', '60px'])
  const glowY = useTransform(y, [0, 1], ['-40px', '40px'])

  /* Secondary blob moves in opposite direction (counter-parallax) */
  const blob2X = useTransform(x, [0, 1], ['40px', '-40px'])
  const blob2Y = useTransform(y, [0, 1], ['30px', '-30px'])

  useEffect(() => {
    healthApi.check()
      .then(() => setApiStatus('online'))
      .catch(() => setApiStatus('offline'))
  }, [])

  return (
    <div className="space-y-20">

      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <motion.section
        variants={FADE_UP}
        initial="hidden"
        animate="show"
        transition={{ duration: 0.5 }}
        className="text-center pt-8 pb-4 relative overflow-hidden"
      >
        {/* Parallax / gyro background */}
        <div className="absolute inset-0 -z-10 pointer-events-none">
          {/* Primary glow — follows pointer */}
          <motion.div
            style={{ x: glowX, y: glowY }}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2
                       w-[700px] h-[500px] rounded-full blur-3xl
                       bg-gradient-to-r from-violet-500/15 via-indigo-500/10 to-blue-500/15"
          />
          {/* Counter-parallax blob */}
          <motion.div
            style={{ x: blob2X, y: blob2Y }}
            className="animate-float-slow absolute top-8 right-1/4
                       w-40 h-40 rounded-full blur-3xl bg-violet-400/10"
          />
          {/* Static drifting blobs */}
          <div className="animate-float absolute bottom-4 left-1/5
                          w-56 h-56 rounded-full blur-3xl bg-indigo-400/8" />
          <div className="animate-float-slower absolute top-1/3 left-8
                          w-28 h-28 rounded-full blur-2xl bg-blue-400/10" />
        </div>

        {/* Status badge */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.15 }}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full
                     bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800
                     shadow-sm text-xs font-medium mb-6"
        >
          <span className={`w-1.5 h-1.5 rounded-full ${
            apiStatus === 'online'  ? 'bg-emerald-500' :
            apiStatus === 'offline' ? 'bg-rose-500' :
                                      'bg-amber-400 animate-pulse'
          }`} />
          <span className={
            apiStatus === 'online'  ? 'text-emerald-700 dark:text-emerald-400' :
            apiStatus === 'offline' ? 'text-rose-700 dark:text-rose-400' :
                                      'text-amber-700 dark:text-amber-400'
          }>
            API {apiStatus === 'checking' ? 'connecting…' : apiStatus}
          </span>

          <span className="w-px h-3 bg-slate-300 dark:bg-slate-600 mx-1" />

          <SparklesIcon className="w-3.5 h-3.5 text-violet-500" />
          <span className="text-slate-600 dark:text-slate-400">Powered by AI</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight mb-6"
        >
          <span className="gradient-text">Research Rover</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="text-lg sm:text-xl text-slate-600 dark:text-slate-400 max-w-2xl mx-auto mb-10 leading-relaxed"
        >
          Discover, analyse, and understand research papers with the power of AI.
          Intelligent search, vector embeddings, and context-aware answers.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.28 }}
          className="flex flex-col sm:flex-row gap-3 justify-center"
        >
          <Link to="/search">
            <Button size="lg" variant="premium" className="gap-2 w-full sm:w-auto">
              <MagnifyingGlassIcon className="w-5 h-5" />
              Start Searching
            </Button>
          </Link>
          <Link to="/chat">
            <Button size="lg" variant="outline" className="gap-2 w-full sm:w-auto">
              <ChatBubbleLeftRightIcon className="w-5 h-5" />
              Open AI Chat
              <ArrowRightIcon className="w-4 h-4 opacity-60" />
            </Button>
          </Link>
        </motion.div>
      </motion.section>

      {/* ── Feature grid ─────────────────────────────────────────────── */}
      <motion.section
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.2 }}
        variants={{ show: { transition: { staggerChildren: 0.1 } } }}
      >
        <motion.div variants={FADE_UP} className="text-center mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 mb-3">
            Everything you need for research
          </h2>
          <p className="text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
            A complete academic research toolkit — search, analyse, chat and export in one place.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {FEATURES.map((f) => (
            <motion.div key={f.title} variants={FADE_UP}>
              <TiltCard href={f.href}>
                <div className="group premium-card p-6 cursor-pointer h-full flex gap-4
                                hover:shadow-lg hover:shadow-violet-500/8
                                hover:border-violet-200 dark:hover:border-violet-800/50
                                transition-all duration-300">
                  <div className={`flex-shrink-0 w-10 h-10 rounded-xl bg-gradient-to-br ${f.gradient}
                                   flex items-center justify-center shadow-sm
                                   group-hover:scale-110 group-hover:shadow-md transition-all duration-200`}>
                    <f.icon className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-1.5">{f.title}</h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{f.desc}</p>
                  </div>
                </div>
              </TiltCard>
            </motion.div>
          ))}
        </div>
      </motion.section>

      {/* ── CTA ──────────────────────────────────────────────────────── */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.4 }}
        className="relative rounded-2xl overflow-hidden"
      >
        <div className="bg-gradient-to-r from-violet-600 to-indigo-600 p-10 text-center text-white">
          <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAiIGhlaWdodD0iMjAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGRlZnM+PHBhdHRlcm4gaWQ9ImEiIHdpZHRoPSIyMCIgaGVpZ2h0PSIyMCIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSI+PGNpcmNsZSBjeD0iMSIgY3k9IjEiIHI9IjEiIGZpbGw9InJnYmEoMjU1LDI1NSwyNTUsMC4xKSIvPjwvcGF0dGVybj48L2RlZnM+PHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0idXJsKCNhKSIvPjwvc3ZnPg==')] opacity-40" />
          {/* Animated CTA blobs */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            <div className="animate-float absolute -top-8 -right-8 w-40 h-40 rounded-full bg-white/5 blur-2xl" />
            <div className="animate-float-slow absolute -bottom-8 -left-8 w-56 h-56 rounded-full bg-white/5 blur-3xl" />
          </div>
          <div className="relative">
            <h2 className="text-2xl sm:text-3xl font-bold mb-3">Ready to accelerate your research?</h2>
            <p className="text-white/80 mb-8 max-w-md mx-auto">
              Search thousands of papers and get AI-powered insights in seconds.
            </p>
            <Link to="/search">
              <Button size="lg"
                className="bg-white text-violet-700 hover:bg-white/90 shadow-xl shadow-black/20 font-semibold gap-2">
                <MagnifyingGlassIcon className="w-5 h-5" />
                Start for free
              </Button>
            </Link>
          </div>
        </div>
      </motion.section>

    </div>
  )
}
