# Approved armored car artwork

Source of truth for the design is the user's attached narrow six-wheel sheet,
not the wider alternate sample. Preserve `approved-sheet-master.png` unchanged.
`hull-without-tires-master.png` is an image-tool edit removing only the six rubber
tires from the middle hull; fenders and the mounting ring remain.

The hull is 157×256 WebP (~12KB), the turret is 147×256 WebP (~9KB).
The turret is extracted unchanged from sheet rectangle (1350,180)-(1620,650).
Its bearing/pivot is (135,321) in that 270×470 source crop. Hull pivot is at
normalized (0.5,0.46), matching the mounting ring. Shared source scaling keeps
hull and turret proportions intact. Six tires span the old outer width of
29×1.76 pixels, retaining the approved hull's narrow aspect ratio.

`js/armored-car-art.js` draws the tires first, then the hull with its fenders,
then the independently rotated turret. It loads two images once, with no
per-frame image reloads or per-vehicle canvas caches. Both images must be ready
before replacing the legacy renderer, avoiding partial hull/turret display.
`sharedVehicleTireStrip` and `truckTirePhase` reuse the truck's cached 8×32 strip
and signed real-displacement phase. Idle, pause and in-place turns do not move
treads. Reverse/coasting motion and repeated parked/driven rendering are handled
by the existing displacement helper; large teleports do not spin the treads.

Gameplay definitions, speed, ammo, fuel, vehicle collisions, gun direction and
pixel wreck rendering are unchanged. The old vector armoredShape remains the
loading/error fallback. Existing caller opacity and independent headings remain.

Validation: a native Canvas composite with turret headings 0/45/90 degrees was
visually reviewed. Tests cover six tire positions, body/turret aspect ratios,
independent rotations, pivot placement, shared resources, signed motion, pause,
owner forwarding, loading fallback and existing wheeled-vehicle behavior.
iPhone hardware has not been tested.

## Medium olive color update

New `*-mid-olive-master.png` originals preserve the earlier source PNGs.
Image-tool edit prompt: change paint only to the approved medium olive-sage
reference (midtones #83925a, highlights #a4b77a, shadows #52683d), retaining
top-down geometry, dark hardware, transparent tire openings and thin outlines.
Truck canopy uses warm khaki sage #a7ae82. Runtime dimensions and draw sizes
remain unchanged; URL versions invalidate cached images.
Hull uses the same canvas dimensions. Turret content is fitted back into
the original 270×470 source crop, bounds (19,16)-(251,453), retaining the
(135,321) rotation pivot before reduction to 147×256 WebP.

## Approved shortened six-wheel redesign (2026-12-01)

The new approved sheet is `approved-short-six-wheel-sheet.png`, preserved unchanged.
The middle hull and right gun mount are cropped into versioned PNG originals and
lightweight WebP runtime assets, leaving all previous artwork intact.
`short-six-wheel-alignment.json` records exact crops, pivots and shared scale.
Runtime hull length is 72px; hull width is 41.26px and outer tire span about 45.6px.
This is slightly larger than the friendly truck and narrower than tracked tanks.
Six existing animated pixel tires remain procedural. The hull and gun use exactly
the same scale, with independent body and gun headings. No extra tire images load.

The directional chassis collider uses three overlapping radius-22 circles at
longitudinal offsets -14/0/14, rotating with the body, independently of gun aim.
Movement, coasting, companion driving, ordinary/gatling bullets, commander rockets,
mines, infantry crushing and enemy-tank contact use this footprint. Turning into
scenery is blocked. Other vehicle colliders, armor, ammunition and weapon balance
are retained. Existing pixel wreck rendering remains unchanged.

Validation: native Canvas composites at three body/gun angles reviewed alongside
the truck; tests cover component aspect ratios/pivots, six tires, cache reuse,
normal movement, narrow side clearance, nose/side bullet hits, rotated collision,
wall-adjacent turning and coasting/companion footprints. No iPhone hardware test.

## Size and loading adjustment (2026-12-01)

The approved source PNG/WebP files are unchanged. Render the body and six tires
at 1.05 times their initial size (75.6px hull length), and the gun mount at
1.30 times its initial size, independently of the body multiplier. Scale each
component around its own mounting pivot. The three-circle chassis collider
uses the same 1.05 multiplier for radius and longitudinal offsets.
Failed image requests retry at most twice, one second apart, with cache-busting
URLs; successful layers remain cached. There are no new timers or image objects.
