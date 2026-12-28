# Motion guide

Watch it first: open `preview/index.html`. "Page changes" plays the moves between pages. "Everything" plays the moves inside them.

## Three rules

1. **It starts where your finger is.** Pages grow from the thing you tapped.
2. **Fast in, soft landing.** Most moves finish in under half a second. Only match day takes longer.
3. **Never make people wait for it.** Data loads while things move. Taps work straight away.

## Feel

| Name | Curve | Use |
|---|---|---|
| Glide | `bezier(0.2, 0.85, 0.25, 1)` | Pages, sheets |
| Burst | `bezier(0.55, 0, 0.2, 1)` | Circle, stripes |
| Pop | `bezier(0.3, 1.6, 0.5, 1)` | Buttons, badges, bubbles |
| Exit | `bezier(0.5, 0, 0.8, 0.4)` | Things leaving |

## Page changes

| Change | Where | How it moves | Time |
|---|---|---|---|
| **Push** | One step deeper | New page slides from the right. The old one drifts left 28% and dims | 420 ms |
| **Sheet** | Crush, report, plan, why, share calendar, log out | Slides up. The page behind shrinks to 93% and dims | 520 in, 360 out |
| **Open** | Match card, chat row, event, idea | What you tapped grows to fill the screen | 560 ms |
| **Circle** | Games, sign up, incoming call | A circle bursts from your finger | 620 ms |
| **Stripes** | Your three matches | Six tiger stripes shut from both sides, the mascot pops, they rip open | 1,500 ms |
| **Heart** | It's mutual | A heart beats once, then opens to fill the screen | 1,050 ms |
| **Tabs** | The five tabs | Only the page moves, 46 px and a fade. The bar stays still and the new tab pops | 340 ms |

**Back always plays the same change in reverse**, except stripes and heart, which go back as a push. Swiping back from the edge works everywhere.

### In React Native
- Push, sheet and tabs come from the navigator. See `starter/mobile/layout.tsx`.
- Circle, open, heart and stripes come from `starter/mobile/PageChange.tsx`. A colour covers the old page, the page changes underneath, then the colour clears:

```tsx
const go = usePageChange();
<Pressable onPress={(e) => go('/game/wheel', 'circle', { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }, '#14110a')} />
go('/mutual', 'heart', undefined, '#1f5c4d');
go('/matches', 'stripes');
```

- For "open", measure the card first with `ref.current.measureInWindow`, and use the card's own colour.
- `preview/index.html` shows the richer browser version, where the new page itself is cut to the shape. Match its timing, not its code.

## Moves inside pages

| Where | What happens | Time |
|---|---|---|
| Any button | Shrinks to 96% while pressed, springs back | 90 in, 230 out |
| Titles | Rise 16 px and fade in | 500 ms |
| Code boxes | Each digit pops in. The button lights up on the last | 450 ms |
| Countdown | Digits roll like an old clock | 1.4 s |
| Your three | Cards deal in. Swipe, and the name scrambles into the next | 480 ms |
| Home, matches out | The card follows your finger. Right says yes, left passes, and the next one grows into place | 260 ms |
| Read, then see | The photo clears one step per prompt | 800 ms |
| It's mutual | Two photos crash together, heart lands, title stamps | 1.2 s |
| Your message | Springs up out of the box | 400 ms |
| Their message | Arrives from the left. Room opens for it first | 340 ms |
| Typing | Three dots hop | 1.1 s loop |
| Heart a message | Double tap, the badge pops on the corner | 450 ms |
| Heart eyes GIF | Hearts float up the screen | 1.9 s |
| Alerts | A stack fans out into a list | 450 ms, 60 apart |
| Chat list | Swipe left for mute and block | follows the finger |
| Edit profile | Lift, drag, the others make room | follows the finger |
| Date wheel | New slices pop in. Spins five turns, slows, the winner blinks 3 times | 3.2 s |
| Half a photo | The halves snap together, white flash, the date stamps on | 700, then 400 |
| Look | The new colour spreads from your finger | 850 ms |
| Checkmarks | Draw themselves | 500 ms |
| Tab icon | Goes solid, hops and wiggles its ears | 550 ms |
| Quiet pages | One slow loop per scene: breathing, snow, a waving paw | 2 to 4 s loop |
| Loading | Grey shapes, and three tigers hopping. Never a spinner | 0.9 s loop |

Exact values are in the style tag of each file in `screens/`.

## Haptics

| Moment | Use |
|---|---|
| Tab, toggle, wheel click | `selectionAsync()` |
| Message sent, card swiped | `impactAsync(Light)` |
| Halves join, wheel lands | `impactAsync(Medium)` |
| It's mutual | `notificationAsync(Success)` |
| Error | `notificationAsync(Warning)` |

## Keep it smooth

- Move only `transform` and `opacity`. Don't animate width, height or blur on long lists.
- "Read, then see" fades between ready-made blurred pictures. Live blur is slow on Android.
- Run animations in Reanimated worklets, never with `setState` on every frame.
- Chat list: use a recycled list, and animate only new messages.
- Test on an older Android phone in a release build. Debug builds always feel slow.

## Reduce Motion

If the phone asks for less motion, every page change becomes an instant swap, loops stop, and nothing flashes. `PageChange.tsx` already checks. The app must make full sense without any movement.
