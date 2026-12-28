// Layout primitives — Stack, Inline, Grid, Container. Spacing is accepted ONLY as a token name,
// never a number or arbitrary value, so layouts can't drift off the scale. Server-component safe.
// Class names are written out in full (not built from strings) so Tailwind can see them.
import type { ComponentProps, ElementType } from 'react';
import { cn } from '../lib/cn';

export type StackGap = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type InlineGap = 'xs' | 'sm' | 'md' | 'lg';

const stackGap: Record<StackGap, string> = { xs: 'gap-stack-xs', sm: 'gap-stack-sm', md: 'gap-stack-md', lg: 'gap-stack-lg', xl: 'gap-stack-xl' };
const inlineGap: Record<InlineGap, string> = { xs: 'gap-inline-xs', sm: 'gap-inline-sm', md: 'gap-inline-md', lg: 'gap-inline-lg' };
const align = { start: 'items-start', center: 'items-center', end: 'items-end', stretch: 'items-stretch', baseline: 'items-baseline' } as const;
const justify = { start: 'justify-start', center: 'justify-center', end: 'justify-end', between: 'justify-between' } as const;

type PolymorphicProps<T extends ElementType> = { as?: T } & Omit<ComponentProps<T>, 'as'>;

export type StackProps<T extends ElementType = 'div'> = PolymorphicProps<T> & {
  /** Vertical rhythm between children: a `space.stack.*` token. */
  gap?: StackGap;
  align?: keyof typeof align;
};

/** Vertical layout with token spacing. */
export function Stack<T extends ElementType = 'div'>({ as, gap = 'md', align: a, className, ...props }: StackProps<T>) {
  const Tag: ElementType = as ?? 'div';
  return <Tag data-slot="stack" className={cn('flex flex-col', stackGap[gap], a && align[a], className)} {...props} />;
}

export type InlineProps<T extends ElementType = 'div'> = PolymorphicProps<T> & {
  /** Horizontal spacing between children: a `space.inline.*` token. */
  gap?: InlineGap;
  align?: keyof typeof align;
  justify?: keyof typeof justify;
  /** Wrap onto new lines instead of overflowing (default true). */
  wrap?: boolean;
};

/** Horizontal layout with token spacing; wraps by default so it survives narrow screens and long Thai text. */
export function Inline<T extends ElementType = 'div'>({ as, gap = 'sm', align: a = 'center', justify: j, wrap = true, className, ...props }: InlineProps<T>) {
  const Tag: ElementType = as ?? 'div';
  return <Tag data-slot="inline" className={cn('flex', wrap && 'flex-wrap', inlineGap[gap], align[a], j && justify[j], className)} {...props} />;
}

const cols = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
} as const;

export type GridProps<T extends ElementType = 'div'> = PolymorphicProps<T> & {
  /** Max columns at the widest breakpoint; collapses to one column on mobile. */
  columns?: keyof typeof cols;
  gap?: StackGap;
};

/** Responsive grid: 1 column on mobile, up to `columns` on wide screens. */
export function Grid<T extends ElementType = 'div'>({ as, columns = 3, gap = 'md', className, ...props }: GridProps<T>) {
  const Tag: ElementType = as ?? 'div';
  return <Tag data-slot="grid" className={cn('grid', cols[columns], stackGap[gap], className)} {...props} />;
}

const widths = { content: 'max-w-content', prose: 'max-w-prose' } as const;

export type ContainerProps<T extends ElementType = 'div'> = PolymorphicProps<T> & {
  /** `size.container.*` token: `content` for pages, `prose` for reading width. */
  width?: keyof typeof widths;
};

/** Centered, width-limited page container with the layout gutter. */
export function Container<T extends ElementType = 'div'>({ as, width = 'content', className, ...props }: ContainerProps<T>) {
  const Tag: ElementType = as ?? 'div';
  return <Tag data-slot="container" className={cn('mx-auto w-full px-layout-gutter', widths[width], className)} {...props} />;
}
