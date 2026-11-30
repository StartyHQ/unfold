# Sightline landing motion

The public page uses original, interactive product UI as its artwork. There is no video, generation request, or simulated job. Terrain and the feature examples are illustrative. The public appearance setting is independent of the studio.

| Moment            | Timing         | Behavior                                                                                                                       |
| ----------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Hero entrance     | 460 ms         | The headline, description, and actions arrive together.                                                                        |
| Canvas trace      | 1,150 ms, once | A drafting line crosses the workspace as the example artboard settles into place. The example is visible from the start.       |
| Sticky navigation | 220 ms         | After scrolling 32 px, the header becomes more compact and uses a translucent background. Menus use the shared 260 ms opening. |
| Preview controls  | 260 ms         | Web/App eases the artboard width. V1/V2 changes the layout, trail trace, and map tint; only the tint eases.                    |
| Feature tabs      | 200 ms         | The selected panel settles into place after a tab or arrow action. It never advances on its own.                               |

Reduced motion removes the entrance, drafting trace, and eased transitions; all content and controls remain. The responsive layouts, token palette, and timing values are in `src/styles.css`.
