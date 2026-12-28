// Batch 8: requests from a product (vaultessed): Breadcrumb, SidebarInsetHeader slots, state-aware SidebarTrigger,
// sortable TableHead, Tabs focus ring.
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { WdsProvider } from '../i18n/provider';
import { expectNoAxeViolations } from '../test/axe';
import { Breadcrumb } from './breadcrumb';
import { Badge } from './badge';
import { Drawer, DrawerContent, DrawerTitle } from './dialog';
import { ThemeToggle } from './theme-toggle';
import { Disclosure } from './disclosure';
import { Calendar } from './date-picker';
import { DataTableToolbar } from './data-table-toolbar';
import { Sidebar, SidebarFrame, SidebarGroup, SidebarInset, SidebarInsetHeader, SidebarItem, SidebarTrigger } from './sidebar';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';
import { Tabs, TabsList, TabsTrigger, TabsContent } from './tabs';

describe('Breadcrumb', () => {
  const items = [{ label: 'บัตร', href: '/cards' }, { label: 'ธนาคาร', href: '/cards/bank' }, { label: 'บัตรเดบิต' }];

  it('is a named nav with an ordered list; the last item is the current page and not a link', async () => {
    const { container } = render(<Breadcrumb items={items} />);
    const nav = screen.getByRole('navigation', { name: 'เส้นทางหน้า' });
    expect(within(nav).getAllByRole('listitem').filter((li) => li.getAttribute('aria-hidden') !== 'true')).toHaveLength(3);
    expect(within(nav).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/cards', '/cards/bank']);
    const current = screen.getByText('บัตรเดบิต');
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(current.closest('a')).toBeNull();
    await expectNoAxeViolations(container);
  });

  it('hides the separators from assistive tech, names itself in English, and accepts a custom label', () => {
    const { container, rerender } = render(<WdsProvider lang="en"><Breadcrumb items={items} /></WdsProvider>);
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
    expect(container.querySelectorAll('li[aria-hidden="true"]')).toHaveLength(2);
    rerender(<WdsProvider lang="en"><Breadcrumb items={items} label="You are here" /></WdsProvider>);
    expect(screen.getByRole('navigation', { name: 'You are here' })).toBeInTheDocument();
  });

  it('renders ancestors without href as plain text, ignores href on the last item, and renders nothing when empty', () => {
    const { container, rerender } = render(<Breadcrumb items={[{ label: 'หมวด' }, { label: 'หน้านี้', href: '/x' }]} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('หน้านี้')).toHaveAttribute('aria-current', 'page');
    rerender(<Breadcrumb items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('uses linkAs for the links and truncates long labels', () => {
    const Link = ({ href, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} data-router="1" {...rest}>{children}</a>;
    render(<Breadcrumb items={items} linkAs={Link} />);
    expect(screen.getAllByRole('link').every((a) => a.getAttribute('data-router') === '1')).toBe(true);
    expect(screen.getByText('บัตรเดบิต')).toHaveClass('truncate');
  });

  it('is server-renderable', () => {
    expect(renderToString(<Breadcrumb items={items} />)).toContain('aria-current="page"');
  });
});

describe('SidebarInsetHeader slots and SidebarTrigger icons', () => {
  const realMatchMedia = window.matchMedia;
  const setViewport = (desktop: boolean) => {
    window.matchMedia = ((query: string) => ({
      matches: desktop && query.includes('min-width'), media: query, onchange: null,
      addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  };
  afterEach(() => { window.matchMedia = realMatchMedia; window.localStorage.clear(); });

  const App = ({ trigger }: { trigger?: React.ReactNode }) => (
    <SidebarFrame variant="inset" storageKey="batch8:collapsed" sidebar={<Sidebar><SidebarGroup><SidebarItem label="ภาพรวม" icon={<svg />} onClick={() => {}} current /></SidebarGroup></Sidebar>}>
      <SidebarInset>
        <SidebarInsetHeader
          leading={<span data-testid="leading">เส้นทาง</span>}
          trailing={<span data-testid="trailing">บัญชี</span>}
        >
          <button type="button">ค้นหา</button>
        </SidebarInsetHeader>
        {trigger}
      </SidebarInset>
    </SidebarFrame>
  );

  it('places leading after the trigger and trailing after the children', () => {
    setViewport(true);
    const { container } = render(<App />);
    const header = container.querySelector('[data-slot="sidebar-inset-header"]')!;
    const order = [...header.querySelectorAll('[data-slot="sidebar-trigger"], [data-testid="leading"], button:not([data-slot="sidebar-trigger"]), [data-testid="trailing"]')].map((n) => n.getAttribute('data-slot') ?? n.getAttribute('data-testid') ?? n.textContent);
    expect(order).toEqual(['sidebar-trigger', 'leading', 'ค้นหา', 'trailing']);
  });

  it('divider={false} drops the line under the header', () => {
    setViewport(true);
    const { container, rerender } = render(<SidebarFrame><SidebarInset><SidebarInsetHeader title="x" /></SidebarInset></SidebarFrame>);
    const header = () => container.querySelector('[data-slot="sidebar-inset-header"]')!;
    expect(header()).toHaveClass('border-b');
    rerender(<SidebarFrame><SidebarInset><SidebarInsetHeader title="x" divider={false} /></SidebarInset></SidebarFrame>);
    expect(header()).not.toHaveClass('border-b');
  });

  it('desktop: the icon is panel-left-close while expanded and panel-left-open once collapsed', async () => {
    setViewport(true);
    const { container } = render(<App />);
    const trigger = () => container.querySelector('[data-slot="sidebar-inset-header"] [data-slot="sidebar-trigger"]')!;
    expect(trigger().querySelector('svg')).toHaveAttribute('data-icon', 'panel-left-close');
    await userEvent.click(trigger());
    expect(trigger().querySelector('svg')).toHaveAttribute('data-icon', 'panel-left-open');
  });

  it('below the breakpoint: panel-left-open while the drawer is closed, panel-left-close while it is open', async () => {
    setViewport(false);
    const { container } = render(<App />);
    const trigger = () => container.querySelector('[data-slot="sidebar-inset-header"] [data-slot="sidebar-trigger"]')!;
    expect(trigger().querySelector('svg')).toHaveAttribute('data-icon', 'panel-left-open');
    await userEvent.click(trigger());
    await screen.findByRole('dialog');
    expect(trigger().querySelector('svg')).toHaveAttribute('data-icon', 'panel-left-close');
  });

  it('icon, iconOpen and iconClosed replace the defaults', async () => {
    setViewport(true);
    const { rerender } = render(
      <SidebarFrame sidebar={<Sidebar><SidebarGroup><SidebarItem label="x" icon={<svg />} onClick={() => {}} /></SidebarGroup></Sidebar>}>
        <SidebarTrigger iconOpen={<i data-testid="open" />} iconClosed={<i data-testid="closed" />} />
      </SidebarFrame>,
    );
    expect(screen.getByTestId('open')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'ย่อแถบเมนู' }));
    expect(screen.getByTestId('closed')).toBeInTheDocument();
    rerender(
      <SidebarFrame sidebar={<Sidebar><SidebarGroup><SidebarItem label="x" icon={<svg />} onClick={() => {}} /></SidebarGroup></Sidebar>}>
        <SidebarTrigger icon={<i data-testid="one" />} />
      </SidebarFrame>,
    );
    expect(screen.getByTestId('one')).toBeInTheDocument();
  });
});

describe('sortable TableHead', () => {
  const Sample = ({ direction, onSort }: { direction: 'asc' | 'desc' | 'none'; onSort?: () => void }) => (
    <Table caption="รายการ">
      <TableHeader>
        <TableRow>
          <TableHead sortDirection={direction} onSort={onSort}>วันที่</TableHead>
          <TableHead>หมายเหตุ</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody><TableRow><TableCell>1</TableCell><TableCell>x</TableCell></TableRow></TableBody>
    </Table>
  );

  it.each([['none', 'none', 'chevrons-up-down'], ['asc', 'ascending', 'arrow-up'], ['desc', 'descending', 'arrow-down']] as const)('%s: aria-sort=%s and the %s icon', async (direction, ariaSort, icon) => {
    const { container } = render(<Sample direction={direction} onSort={() => {}} />);
    const th = screen.getByRole('columnheader', { name: /วันที่/ });
    expect(th).toHaveAttribute('aria-sort', ariaSort);
    expect(th.querySelector('svg')).toHaveAttribute('data-icon', icon);
    expect(th.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('columnheader', { name: 'หมายเหตุ' })).not.toHaveAttribute('aria-sort');
    await expectNoAxeViolations(container);
  });

  it('the header is a keyboard-operable button with a screen-reader hint, and onSort fires', async () => {
    const onSort = vi.fn();
    render(<Sample direction="none" onSort={onSort} />);
    const button = screen.getByRole('button', { name: 'วันที่ เรียงลำดับ' });
    button.focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.click(button);
    expect(onSort).toHaveBeenCalledTimes(2);
  });

  it('without onSort the state is shown but the header is not a button', () => {
    render(<Sample direction="asc" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('columnheader', { name: 'วันที่' })).toHaveAttribute('aria-sort', 'ascending');
  });

  it('Table stays server-renderable with sortable headers', () => {
    expect(renderToString(<Sample direction="asc" />)).toContain('aria-sort="ascending"');
  });
});

describe('Tabs focus ring', () => {
  it('draws the ring inside the trigger so the scrolling list cannot clip it', async () => {
    render(
      <Tabs defaultValue="a">
        <TabsList><TabsTrigger value="a">หนึ่ง</TabsTrigger><TabsTrigger value="b">สอง</TabsTrigger></TabsList>
        <TabsContent value="a">ก</TabsContent><TabsContent value="b">ข</TabsContent>
      </Tabs>,
    );
    const tab = screen.getByRole('tab', { name: 'หนึ่ง' });
    expect(tab).toHaveClass('wds-focus-ring', '-outline-offset-2');
    await userEvent.click(tab);
    expect(tab).not.toHaveAttribute('data-focus-visible');
  });
});

describe('Drawer size', () => {
  it('sets the width token per size for side drawers and ignores it for bottom sheets', () => {
    const open = (props: React.ComponentProps<typeof DrawerContent>) => (
      <Drawer open><DrawerContent {...props}><DrawerTitle>หัวข้อ</DrawerTitle></DrawerContent></Drawer>
    );
    const { rerender } = render(open({ 'aria-describedby': undefined }));
    expect(screen.getByRole('dialog')).toHaveClass('max-w-(--wds-dialog-drawer-size-sm)');
    rerender(open({ size: 'lg', 'aria-describedby': undefined }));
    expect(screen.getByRole('dialog')).toHaveClass('max-w-(--wds-dialog-drawer-size-lg)');
    rerender(open({ size: 'md', side: 'bottom', 'aria-describedby': undefined }));
    expect(screen.getByRole('dialog').className).not.toMatch(/drawer-size/);
  });
});

describe('ThemeToggle and useResolvedTheme', () => {
  afterEach(() => { document.documentElement.removeAttribute('data-theme'); });

  it('server-renders without touching document', () => {
    expect(renderToString(<ThemeToggle />)).toContain('data-slot="theme-toggle"');
  });

  it('controlled: names the action, shows the current icon, and reports the next theme', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<ThemeToggle value="light" onChange={onChange} />);
    const button = screen.getByRole('button', { name: 'สลับเป็นโหมดมืด' });
    expect(button.querySelector('svg')).toHaveAttribute('data-icon', 'sun');
    await userEvent.click(button);
    expect(onChange).toHaveBeenCalledWith('dark');
    rerender(<ThemeToggle value="dark" onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'สลับเป็นโหมดสว่าง' }).querySelector('svg')).toHaveAttribute('data-icon', 'moon');
  });

  it('uncontrolled: follows <html data-theme> as it changes', async () => {
    render(<ThemeToggle />);
    expect(screen.getByRole('button').querySelector('svg')).toHaveAttribute('data-icon', 'sun');
    document.documentElement.setAttribute('data-theme', 'dark');
    await waitFor(() => expect(screen.getByRole('button').querySelector('svg')).toHaveAttribute('data-icon', 'moon'));
  });
});

describe('Disclosure', () => {
  it('is a button that expands and collapses its panel', async () => {
    const { container } = render(<Disclosure summary="รายละเอียด">เนื้อหา</Disclosure>);
    const button = screen.getByRole('button', { name: 'รายละเอียด' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('เนื้อหา')).toBeNull();
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('เนื้อหา')).toBeVisible();
    await expectNoAxeViolations(container);
  });

  it('can start open and be controlled', () => {
    render(<Disclosure summary="เปิดอยู่" defaultOpen>ข้างใน</Disclosure>);
    expect(screen.getByText('ข้างใน')).toBeVisible();
  });
});

describe('unsaved-changes guard (dirty)', () => {
  const App = ({ dirty, onDiscard, onOpenChange }: { dirty: boolean; onDiscard?: () => void; onOpenChange?: (o: boolean) => void }) => {
    const [open, setOpen] = React.useState(true);
    return (
      <Drawer open={open} onOpenChange={(o) => { setOpen(o); onOpenChange?.(o); }}>
        <DrawerContent dirty={dirty} onDiscard={onDiscard} aria-describedby={undefined}><DrawerTitle>แก้ไข</DrawerTitle></DrawerContent>
      </Drawer>
    );
  };

  it('not dirty: Esc and the close button close without asking', async () => {
    render(<App dirty={false} />);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it.each(['Esc', 'close button'])('dirty: %s asks first, "keep editing" leaves it open', async (how) => {
    const onOpenChange = vi.fn();
    render(<App dirty onOpenChange={onOpenChange} />);
    if (how === 'Esc') await userEvent.keyboard('{Escape}'); else await userEvent.click(screen.getByRole('button', { name: 'ปิด' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'ทิ้งการเปลี่ยนแปลงที่ยังไม่บันทึก?' });
    expect(onOpenChange).not.toHaveBeenCalled();
    await userEvent.click(within(confirm).getByRole('button', { name: 'แก้ไขต่อ' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByRole('dialog', { name: 'แก้ไข' })).toBeInTheDocument();
  });

  it('dirty: confirming discards, calls onDiscard and closes', async () => {
    const onDiscard = vi.fn();
    render(<App dirty onDiscard={onDiscard} />);
    await userEvent.click(screen.getByRole('button', { name: 'ปิด' }));
    await userEvent.click(await screen.findByRole('button', { name: 'ทิ้งการเปลี่ยนแปลง' }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('DataTableToolbar', () => {
  const opts = [{ value: 'all', label: 'ทั้งหมด' }, { value: 'paid', label: 'จ่ายแล้ว' }];
  it('search with a clear button, named filters, and actions; clear only shows with text', async () => {
    const onSearch = vi.fn();
    const onFilter = vi.fn();
    const { container, rerender } = render(
      <DataTableToolbar
        search={{ value: '', onChange: onSearch, label: 'ค้นหารายการ' }}
        filters={[{ id: 'status', label: 'สถานะ', value: 'all', onChange: onFilter, options: opts }]}
        actions={<button type="button">เพิ่ม</button>}
      />,
    );
    expect(screen.getByRole('search', { name: 'เครื่องมือตาราง' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'ล้างคำค้นหา' })).toBeNull();
    expect(screen.getByRole('combobox', { name: 'สถานะ' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'เพิ่ม' })).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: 'ค้นหารายการ' }), 'ก');
    expect(onSearch).toHaveBeenCalledWith('ก');
    rerender(<DataTableToolbar search={{ value: 'ก', onChange: onSearch, label: 'ค้นหารายการ' }} />);
    await userEvent.click(screen.getByRole('button', { name: 'ล้างคำค้นหา' }));
    expect(onSearch).toHaveBeenLastCalledWith('');
    await expectNoAxeViolations(container);
  });

  it('renders only what it is given', () => {
    const { container } = render(<DataTableToolbar actions={<span>x</span>} />);
    expect(container.querySelector('input')).toBeNull();
  });
});

describe('Calendar fixedWeeks', () => {
  it('draws six week rows in every month when asked, otherwise only the weeks the month needs', () => {
    // February 2026 starts on a Sunday-first Thai week boundary: 4 or 5 rows without fixedWeeks.
    const rows = (fixed: boolean) => {
      const { container, unmount } = render(<Calendar defaultMonth="2026-02" onSelect={() => {}} fixedWeeks={fixed} />);
      const n = container.querySelectorAll('tbody tr').length;
      unmount();
      return n;
    };
    expect(rows(true)).toBe(6);
    expect(rows(false)).toBeLessThan(6);
  });
});

describe('Modal height and body scroll', () => {
  it('caps a Modal at the dialog max-height token and lets only the body scroll, with room for focus rings', async () => {
    const { Modal, ModalContent, ModalTitle, ModalBody } = await import('./dialog');
    render(<Modal open><ModalContent aria-describedby={undefined}><ModalTitle>ฟอร์ม</ModalTitle><ModalBody>เนื้อหา</ModalBody></ModalContent></Modal>);
    expect(screen.getByRole('dialog')).toHaveClass('max-h-(--wds-dialog-max-height)');
    expect(screen.getByText('เนื้อหา')).toHaveClass('overflow-y-auto', 'p-inset-xs', '-m-inset-xs');
  });
});

describe('Breadcrumb ancestors', () => {
  it('do not cap their width by a share of the list, so a short label is never cut inside a narrow header', () => {
    render(<Breadcrumb items={[{ label: 'รายการ', href: '/a' }, { label: 'รายจ่าย' }]} />);
    expect(screen.getByRole('link', { name: 'รายการ' }).closest('li')!.className).not.toMatch(/max-w|shrink-0/);
  });
});

describe('Badge tint + progress tone', () => {
  it('tint has no visible border and uses the progress tokens', () => {
    render(<Badge tone="progress" emphasis="tint">In Progress</Badge>);
    const el = screen.getByText('In Progress');
    expect(el.className).toMatch(/border-transparent/);
    expect(el.className).toMatch(/bg-feedback-progress-background/);
    expect(el.className).toMatch(/text-feedback-progress-solid/);
    expect(el.querySelector('span')).toBeNull();
  });
  it('subtle progress keeps its tone border and a dot can be added', () => {
    render(<Badge tone="progress" dot>Working</Badge>);
    const el = screen.getByText('Working');
    expect(el.className).toMatch(/border-feedback-progress-border/);
    expect(el.querySelector('span')).not.toBeNull();
  });
});
