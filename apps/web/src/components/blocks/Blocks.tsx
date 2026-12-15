import type { ComponentType } from 'react';
import type { ApiBlockListModel, IApiElementModel } from '@/api';
import { HeroBanner } from '@/components/blocks/HeroBanner';

// One entry per IsElement doctype allowed in a block list. TypeScript fails the build when a
// new element type appears in the generated union without a component here.
const blocks: {
  [K in IApiElementModel['contentType']]: ComponentType<
    Extract<IApiElementModel, { contentType: K }>
  >;
} = {
  heroBanner: HeroBanner,
};

export function Blocks({ list }: { list?: ApiBlockListModel | null }) {
  return list?.items.map(({ content }) => {
    const Block = blocks[content.contentType] as ComponentType<IApiElementModel>;
    return <Block key={content.id} {...content} />;
  });
}
