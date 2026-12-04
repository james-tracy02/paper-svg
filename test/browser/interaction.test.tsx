/** What `resolveInteraction` gives a node has to reach the DOM when it changes, not only on the first render. */
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { NodeBuilder, RigLayers, SpriteBuilder, useRenderNodes, type Node, type RigLayersProps } from "../../src";

type LayersProps = Pick<RigLayersProps, "resolveInteraction"> & { body: Node };
const scopeId = (suffix: string) => `test_${suffix}`;
const Layers = ({ body, resolveInteraction }: LayersProps) => (
  <RigLayers body={body} nodes={useRenderNodes(body)} scopeId={scopeId} resolveInteraction={resolveInteraction} />
);

const cleanups: Array<() => void> = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
});

it("gives an articulated part's shape the pointer cursor while it's clickable, and grab again after", () => {
  const sprite = new SpriteBuilder().setShape("rect").setFill("#abcdef").build();
  const body = new NodeBuilder("joint")
    .setSprite(sprite)
    .setArticulated(true)
    .addAttachments(new NodeBuilder("part").setSprite(sprite).build())
    .build();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  cleanups.push(() => {
    root.unmount();
    host.remove();
  });
  const cursor = (resolveInteraction?: RigLayersProps["resolveInteraction"]) => {
    flushSync(() =>
      root.render(
        <svg>
          <Layers body={body} resolveInteraction={resolveInteraction} />
        </svg>,
      ),
    );
    return getComputedStyle(host.querySelector('[data-render-id="part"] rect')!).cursor;
  };

  expect(cursor()).toBe("grab");
  expect(cursor((g) => (g.id === "part" ? { clickable: true, onSelect: () => {} } : undefined))).toBe("pointer");
  expect(cursor()).toBe("grab");
});
