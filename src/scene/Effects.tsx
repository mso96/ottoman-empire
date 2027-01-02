import { BrightnessContrast, Bloom, EffectComposer, HueSaturation, N8AO, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { BlendFunction, ToneMappingMode } from 'postprocessing'
import { useCourt } from '../store'
import type { Mood } from '../types'

// Colour grade per mood: [hue, saturation, brightness, contrast]
const GRADE: Record<Mood, [number, number, number, number]> = {
  content: [0, 0.02, -0.01, 0.1],
  festive: [0.03, 0.2, 0.03, 0.06],
  melancholy: [-0.08, -0.28, -0.04, 0.02],
  wrathful: [-0.03, 0.06, -0.05, 0.16],
}

// Depth of field is left out on purpose: postprocessing's DepthOfFieldEffect turned gold and brass
// highlights into black holes here (not a brightness overflow; clamping did not help).
// ?nofx=ao,bloom,grain switches single effects off (for checking artifacts)
const OFF = new Set((new URLSearchParams(location.search).get('nofx') ?? '').split(','))

/** `plain` leaves out the soft shade in the corners (ambient occlusion). */
export function Effects({ plain }: { plain: boolean }) {
  const quality = useCourt((s) => s.quality)
  const mood = useCourt((s) => s.mood)
  const [hue, sat, bright, contrast] = GRADE[mood]
  if (quality === 'low') {
    return (
      <EffectComposer multisampling={0}>
        <Bloom mipmapBlur luminanceThreshold={1} intensity={0.6} radius={0.6} />
        <HueSaturation hue={hue} saturation={sat} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={0.3} darkness={0.6} />
      </EffectComposer>
    )
  }
  return (
    <EffectComposer multisampling={0}>
      {plain || OFF.has('ao') ? <></> : <N8AO aoRadius={1.2} distanceFalloff={1} intensity={2.2} quality="medium" halfRes />}
      {OFF.has('bloom') ? <></> : <Bloom mipmapBlur luminanceThreshold={0.95} luminanceSmoothing={0.2} intensity={0.4} radius={0.6} />}
      <HueSaturation hue={hue} saturation={sat} />
      <BrightnessContrast brightness={bright} contrast={contrast} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      {OFF.has('grain') ? <></> : <Noise premultiply blendFunction={BlendFunction.SCREEN} opacity={0.32} />}
      <Vignette offset={0.26} darkness={0.62} />
      <SMAA />
    </EffectComposer>
  )
}
