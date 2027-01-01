"""Who is who at court: age, build, face, cloth, headgear and hair. Cloth: (file in tex/, repeat in metres)."""
S = {'old': 'old_caucasian_male/old_lightskinned_male_diffuse.png', 'mid': 'middleage_caucasian_male/middleage_lightskinned_male_diffuse.png', 'young': 'young_caucasian_male/young_lightskinned_male_diffuse.png'}

JANISSARY = dict(inner=dict(cloth=('sand_plain', (.30, .30)), hem=.36, flare=.13), trim=(.62, .43, .13), turban=dict(bork=True, color=(.80, .77, .70), band=.080))

PEOPLE = {
    'sadrazam': dict(  # about 70, stern
        body=dict(age=0.84, weight=0.66, muscle=0.55, height=0.62, proportions=0.6, targets={
            'nose/nose-hump-incr': .75, 'nose/nose-scale-vert-incr': .35, 'nose/nose-point-down': .35, 'nose/nose-scale-depth-incr': .35, 'nose/nose-width2-incr': .2,
            'head/head-rectangular': .35, 'eyebrows/eyebrows-angle-down': .15, 'cheek/*cheek-bones-incr': .5, 'cheek/*cheek-inner-decr': .3}),
        skin=S['old'], tone=(.86, .87, .84), wrinkle=6, brow='eyebrow009', brow_add=(.36, .34, .315), eyes='brown',
        inner=dict(cloth=('green_pinecone', (.32, .70))), outer=dict(cloth=('ivory_wreath', (.6, .685))), fur=(.17, .10, .06), sash=((.50, .045, .07), (.80, .60, .26)),
        beard=dict(color=(.62, .59, .55), chin=.15, cheek=.035), turban=dict(height=.27), jewel=True, dagger=True),
    'katip': dict(  # 22, slight, first moustache
        body=dict(age=0.47, weight=0.40, muscle=0.42, height=0.46, proportions=0.7, race=dict(caucasian=.8, asian=.15, african=.05), targets={
            'nose/nose-hump-incr': .25, 'nose/nose-scale-horiz-decr': .3, 'head/head-oval': .6, 'chin/chin-width-decr': .3, 'mouth/mouth-scale-horiz-decr': .2, 'eyebrows/eyebrows-trans-up': .3}),
        skin=S['young'], tone=(.93, .90, .86), wrinkle=2, brow='eyebrow001', brow_add=(.02, .012, .008), eyes='green',
        inner=dict(cloth=('cream_pinecone', (.24, .52)), flare=.10), outer=dict(cloth=('blue_tulip', (.42, .63)), flare=.16, cuff=.05), trim=(.55, .36, .12), sash=((.78, .70, .52), (.55, .12, .12)),
        beard=dict(color=(.10, .065, .04), mix=.02, lip_only=True, lip_len=.36, n=1300, width=.0045), turban=dict(height=.17, bulge=.036, wraps=4, cap=(.03, .07, .20), band=.080)),
    'defterdar': dict(  # 45, stout, black beard
        body=dict(age=0.63, weight=0.97, muscle=0.45, height=0.44, proportions=0.45, race=dict(caucasian=.85, asian=.05, african=.1), targets={
            'head/head-fat-incr': .75, 'head/head-round': .6, 'nose/nose-volume-incr': .6, 'nose/nose-scale-horiz-incr': .5, 'cheek/*cheek-volume-incr': .6, 'neck/neck-double-incr': .6, 'eyebrows/eyebrows-angle-up': .2}),
        skin=S['mid'], tone=(.88, .85, .80), wrinkle=4, brow='eyebrow012', brow_add=(.02, .014, .010), eyes='brown',
        inner=dict(cloth=('cream_pinecone', (.32, .70)), flare=.12), outer=dict(cloth=('plum_ogee', (.38, .72)), flare=.18), fur=(.42, .27, .15), sash=((.10, .30, .24), (.80, .62, .28)),
        beard=dict(color=(.075, .052, .038), mix=.02, chin=.075, cheek=.030, n=1700), turban=dict(height=.20, bulge=.062, wraps=4), ),
    'mimar': dict(  # late fifties, tall, weathered
        body=dict(age=0.74, weight=0.50, muscle=0.68, height=0.65, proportions=0.6, race=dict(caucasian=.65, asian=.3, african=.05), targets={
            'nose/nose-scale-vert-incr': .5, 'nose/nose-point-width-incr': .4, 'head/head-invertedtriangular': .3, 'cheek/*cheek-bones-incr': .8, 'forehead/forehead-scale-vert-incr': .3}),
        skin=S['mid'], tone=(.78, .73, .66), wrinkle=9, brow='eyebrow008', brow_add=(.14, .12, .10), eyes='brownlight',
        inner=dict(cloth=('sand_plain', (.30, .30))), outer=dict(cloth=('umber_palmette', (.24, .45)), sleeve=.45, cuff=.06), trim=(.10, .045, .02), sash=((.34, .19, .09), (.70, .58, .36)),
        beard=dict(color=(.46, .42, .37), mix=.12, chin=.10, cheek=.028), turban=dict(height=.20, bulge=.040, wraps=4.5, color=(.70, .64, .52), cap=(.12, .07, .03))),
    'muneccim': dict(  # past eighty, thin, bent, white to the waist
        body=dict(age=0.97, weight=0.30, muscle=0.30, height=0.52, proportions=0.5, targets={
            'nose/nose-hump-incr': .5, 'nose/nose-point-down': .6, 'nose/nose-scale-vert-incr': .5, 'head/head-oval': .5, 'cheek/*cheek-volume-decr': .9, 'cheek/*cheek-bones-incr': .7, 'ears/*ear-scale-incr': .5}),
        skin=S['old'], tone=(.92, .90, .87), wrinkle=9, brow='eyebrow009', brow_add=(.62, .61, .59), eyes='bluegreen',
        inner=dict(cloth=('sand_plain', (.30, .30)), flare=.10), outer=dict(cloth=('night_flower', (.40, .50)), sleeve=.62, cuff=.13, flare=.20), trim=(.60, .42, .14), sash=((.09, .12, .28), (.75, .60, .30)),
        beard=dict(color=(.86, .85, .82), mix=.03, chin=.30, cheek=.05, n=1900), turban=dict(height=.12, bulge=.030, wraps=3, cap=(.30, .20, .10), cap_h=.20), stoop=15),
    'guard1': dict(  # the door guards are janissaries: thirties, heavy moustache, scarlet
        body=dict(age=0.58, weight=0.58, muscle=0.80, height=0.60, proportions=0.7, race=dict(caucasian=.8, asian=.1, african=.1), targets={
            'head/head-square': .4, 'chin/chin-width-incr': .3, 'nose/nose-hump-incr': .6, 'cheek/*cheek-bones-incr': .3, 'eyebrows/eyebrows-angle-down': .4}),
        skin=S['mid'], tone=(.84, .78, .71), wrinkle=5, brow='eyebrow009', brow_add=(.03, .02, .014), eyes='brown', **JANISSARY,
        outer=dict(cloth=('scarlet_plain', (.30, .30)), hem=.42, flare=.17, sleeve=.60, cuff=.05, gap=(.05, .12)), legs=(.05, .09, .20), sash=((.70, .52, .16), (.16, .20, .42)),
        beard=dict(color=(.09, .06, .042), mix=.03, lip_only=True, lip_len=1.25, curl_up=.35, n=2400, width=.008)),
    'guard2': dict(  # mid twenties, lean, navy
        body=dict(age=0.50, weight=0.46, muscle=0.68, height=0.64, proportions=0.75, race=dict(caucasian=.7, asian=.25, african=.05), targets={
            'head/head-oval': .5, 'nose/nose-scale-horiz-decr': .2, 'chin/chin-prominent-incr': .3, 'cheek/*cheek-volume-decr': .4}),
        skin=S['young'], tone=(.88, .83, .77), wrinkle=2, brow='eyebrow001', brow_add=(.05, .03, .018), eyes='green', **JANISSARY,
        outer=dict(cloth=('navy_plain', (.30, .30)), hem=.42, flare=.17, sleeve=.60, cuff=.05, gap=(.05, .12)), legs=(.32, .035, .03), sash=((.62, .10, .07), (.80, .62, .28)),
        beard=dict(color=(.16, .10, .06), mix=.03, lip_only=True, lip_len=.6, n=1600, width=.0055)),
    'cellat': dict(  # early thirties, a wall of a man
        body=dict(age=0.57, weight=0.74, muscle=1.0, height=0.69, proportions=0.75, race=dict(caucasian=.6, asian=.15, african=.25), targets={
            'head/head-square': .7, 'chin/chin-width-incr': .6, 'chin/chin-prominent-incr': .4, 'nose/nose-scale-horiz-incr': .5, 'nose/nose-hump-incr': .4, 'eyebrows/eyebrows-angle-down': .6, 'eyebrows/eyebrows-trans-down': .5, 'neck/neck-scale-horiz-incr': .6}),
        skin=S['mid'], tone=(.92, .83, .74), wrinkle=6, brow='eyebrow009', brow_add=(.012, .010, .010), eyes='brown',
        inner=dict(cloth=('blood_plain', (.30, .30)), hem=.52, flare=.12, sleeve=.02, cuff=.035), outer=dict(cloth=('black_damask', (.34, .51)), hem=.60, flare=.15, sleeve=-.55, cuff=.05, gap=(.07, .15)),
        trim=(.028, .015, .010), sash=((.085, .045, .028), (.16, .09, .05)), legs=(.035, .032, .036), bare_arm=.34,
        beard=dict(color=(.045, .034, .030), mix=.012, lip_only=True, lip_len=1.7, curl_up=.45, whiskers=.045, n=3000, width=.009), turban=dict(height=.12, bulge=.022, wraps=3.5, color=(.16, .012, .014), cap=(.03, .02, .02), band=.075)),
}
