import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { Progress } from './progress';
import { Skeleton } from './skeleton';
import { EmptyState } from './empty-state';
import { LoadingState } from './loading-state';
import { ErrorState } from './error-state';
import { Button } from './button';
import { WdsProvider } from '../i18n/provider';
import { expectNoAxeViolations } from '../test/axe';

describe('Progress', () => {
  it('determinate: named progressbar with value and localized valuetext', () => {
    render(<Progress label="อัปโหลดไฟล์" value={45} showValue />);
    const bar = screen.getByRole('progressbar', { name: 'อัปโหลดไฟล์' });
    expect(bar).toHaveAttribute('aria-valuenow', '45');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(bar).toHaveAttribute('aria-valuetext', '45%');
  });

  it('indeterminate omits aria-valuenow; labelHidden uses aria-label; circular is named too', () => {
    render(<div><Progress label="กำลังประมวลผล" labelHidden /><Progress label="Sync" variant="circular" value={30} /></div>);
    const hidden = screen.getByRole('progressbar', { name: 'กำลังประมวลผล' });
    expect(hidden).not.toHaveAttribute('aria-valuenow');
    expect(screen.getByRole('progressbar', { name: 'Sync' })).toHaveAttribute('aria-valuenow', '30');
  });

  it('has no axe violations', async () => {
    const { container } = render(<div><Progress label="A" value={20} /><Progress label="B" /><Progress label="C" variant="circular" value={60} showValue /></div>);
    await expectNoAxeViolations(container);
  });
});

describe('Skeleton', () => {
  it('is hidden from assistive tech and renders one bar per line', () => {
    const { container } = render(<Skeleton lines={3} />);
    const root = container.querySelector('[data-slot="skeleton"]')!;
    expect(root).toHaveAttribute('aria-hidden', 'true');
    expect(root.children).toHaveLength(3);
  });

  it('renders children once loading is false; server-renderable', () => {
    render(<Skeleton loading={false}><p>เนื้อหาจริง</p></Skeleton>);
    expect(screen.getByText('เนื้อหาจริง')).toBeInTheDocument();
    expect(renderToString(<Skeleton shape="circle" />)).toContain('aria-hidden="true"');
  });
});

describe('EmptyState', () => {
  it('renders a heading at the requested level with actions; icon is decorative', () => {
    const { container } = render(<EmptyState title="ยังไม่มีโปรเจกต์" description="เริ่มต้นด้วยการสร้างโปรเจกต์แรก" headingLevel={3} primaryAction={<Button>สร้างโปรเจกต์</Button>} />);
    expect(screen.getByRole('heading', { level: 3, name: 'ยังไม่มีโปรเจกต์' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'สร้างโปรเจกต์' })).toBeInTheDocument();
    expect(container.querySelector('svg')!.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('is server-renderable and has no axe violations', async () => {
    expect(renderToString(<EmptyState variant="no-results" title="ไม่พบผลลัพธ์" />)).toContain('data-slot="empty-state"');
    const { container } = render(<EmptyState variant="no-results" title="ไม่พบผลลัพธ์" description="ลองเปลี่ยนคำค้นหา" />);
    await expectNoAxeViolations(container);
  });
});

describe('LoadingState', () => {
  afterEach(() => vi.useRealTimers());

  it('stays silent for fast loads, then announces once, then says it is still loading', () => {
    vi.useFakeTimers();
    render(<LoadingState />);
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement(); // nothing for the first 300ms
    expect(status.closest('[aria-busy="true"]')).not.toBeNull();
    act(() => vi.advanceTimersByTime(300));
    expect(status).toHaveTextContent('กำลังโหลด…');
    act(() => vi.advanceTimersByTime(10000));
    expect(status).toHaveTextContent('ยังโหลดอยู่ อาจใช้เวลาสักครู่…');
  });

  it('with a skeleton: shows the skeleton and keeps the label for screen readers only', () => {
    vi.useFakeTimers();
    render(<WdsProvider lang="en"><LoadingState><Skeleton lines={2} /></LoadingState></WdsProvider>);
    act(() => vi.advanceTimersByTime(300));
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    expect(document.querySelector('[data-slot="skeleton"]')).not.toBeNull();
  });

  it('has no axe violations', async () => {
    const { container } = render(<LoadingState delayMs={0} indicator={<svg viewBox="0 0 1 1"><path d="M0 0h1v1H0z" /></svg>} />);
    await expectNoAxeViolations(container);
  });
});

describe('LoadingState custom indicator', () => {
  afterEach(() => vi.useRealTimers());

  it('delays the decorative visual and keeps the slow-loading announcement', () => {
    vi.useFakeTimers();
    const { container } = render(<WdsProvider lang="en"><LoadingState indicator={<svg data-testid="loading-art" />} /></WdsProvider>);
    expect(screen.queryByTestId('loading-art')).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(300));
    expect(container.querySelector('[data-slot="loading-indicator"]')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    act(() => vi.advanceTimersByTime(9700));
    expect(screen.getByRole('status')).toHaveTextContent('Still loading. This may take a moment…');
    expect(screen.getByTestId('loading-art')).toBeInTheDocument();
  });

  it('keeps skeleton children as the visual when both are provided', () => {
    render(<LoadingState delayMs={0} indicator={<svg data-testid="unused-art" />}><Skeleton lines={2} /></LoadingState>);
    expect(screen.queryByTestId('unused-art')).not.toBeInTheDocument();
    expect(document.querySelector('[data-slot="skeleton"]')).not.toBeNull();
    expect(screen.getByRole('status')).toHaveClass('sr-only');
  });
});

describe('StatusPanel illustration slot', () => {
  const Art = () => <svg data-testid="art" viewBox="0 0 4 3"><path d="M0 0h4v3H0z" /></svg>;
  it('EmptyState shows the illustration instead of the icon, hidden from assistive tech', () => {
    const { container } = render(<EmptyState title="ยังไม่มีรายการ" illustration={<Art />} />);
    const slot = container.querySelector('[data-slot="status-illustration"]')!;
    expect(slot).toHaveAttribute('aria-hidden', 'true');
    expect(slot).toContainElement(screen.getByTestId('art'));
    expect(container.querySelector('.rounded-pill')).toBeNull();
    expect(screen.getByRole('heading', { name: 'ยังไม่มีรายการ' })).toBeInTheDocument();
  });
  it('ErrorState shows the illustration instead of the kind icon and keeps retry', () => {
    const onRetry = vi.fn();
    const { container } = render(<ErrorState kind="offline" illustration={<Art />} onRetry={onRetry} />);
    expect(container.querySelector('[data-slot="status-illustration"]')).toContainElement(screen.getByTestId('art'));
    expect(container.querySelector('.rounded-pill')).toBeNull();
    fireEvent.click(screen.getByRole('button'));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe('ErrorState', () => {
  it('localized defaults per kind, retry, selectable error code', async () => {
    const onRetry = vi.fn();
    render(<WdsProvider lang="en"><ErrorState kind="forbidden" onRetry={onRetry} errorId="ERR-7F3A" /></WdsProvider>);
    expect(screen.getByRole('heading', { name: 'You don’t have access' })).toBeInTheDocument();
    expect(screen.getByText('Ask an admin for access to this page.')).toBeInTheDocument();
    expect(screen.getByText('ERR-7F3A')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('live errors are alerts; autoFocus moves focus to the heading', () => {
    render(<ErrorState kind="offline" live autoFocus />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'ไม่มีการเชื่อมต่ออินเทอร์เน็ต' })).toHaveFocus();
  });

  it('has no axe violations', async () => {
    const { container } = render(<ErrorState kind="server" onRetry={() => {}} errorId="E-500" />);
    await expectNoAxeViolations(container);
  });
});
