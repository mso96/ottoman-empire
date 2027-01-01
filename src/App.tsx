import { useEffect } from 'react'
import { Scene } from './scene/Scene'
import { boot, closeDivan, holdDivan, openFerman } from './controller'
import { useCourt } from './store'
import { sound } from './audio/ambience'
import { NameTags } from './ui/NameTags'
import { Hud } from './ui/Hud'
import { HoverLabel } from './ui/HoverLabel'
import { Captions } from './ui/Captions'
import { AudienceCard } from './ui/AudienceCard'
import { ArzCard } from './ui/ArzCard'
import { MicButton } from './ui/MicButton'
import { KatipWhisper } from './ui/KatipWhisper'
import { NewsFeed } from './ui/NewsFeed'
import { FermanModal } from './ui/FermanModal'
import { ShareCard } from './ui/ShareCard'
import { ClipReady } from './ui/ClipReady'
import { DivanSummary } from './ui/DivanSummary'
import { Setup } from './ui/Setup'
import { Help } from './ui/Help'
import { Loader } from './ui/Loader'
import { ModelBadge } from './ui/ModelBadge'
import { WalkBar } from './ui/WalkBar'

export function App() {
  useEffect(() => {
    void boot()
    // browsers only allow sound after a click: resume on the first one if the Sultan wants sound
    const first = () => {
      if (!useCourt.getState().muted) sound.setMuted(false)
      window.removeEventListener('pointerdown', first)
      window.removeEventListener('keydown', first)
    }
    window.addEventListener('pointerdown', first)
    window.addEventListener('keydown', first)
    const keys = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || e.metaKey || e.ctrlKey) return
      const s = useCourt.getState()
      if (s.fermanOpen || s.showHelp || s.showSetup) return
      if (e.key === 'f') openFerman()
      if (e.key === 'v') s.divan.phase === 'idle' ? void holdDivan() : closeDivan()
    }
    window.addEventListener('keydown', keys)
    return () => {
      window.removeEventListener('pointerdown', first)
      window.removeEventListener('keydown', first)
      window.removeEventListener('keydown', keys)
    }
  }, [])
  return (
    <>
      <div className="stage">
        <Scene />
      </div>
      <NameTags />
      <Captions />
      <WalkBar />
      <Hud />
      <NewsFeed />
      <HoverLabel />
      <AudienceCard />
      <ArzCard />
      <MicButton />
      <KatipWhisper />
      <ClipReady />
      <DivanSummary />
      <FermanModal />
      <ShareCard />
      <Help />
      <Setup />
      <Loader />
      <ModelBadge />
    </>
  )
}
