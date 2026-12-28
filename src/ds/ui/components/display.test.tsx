import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { Badge } from './badge';
import { Alert } from './alert';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './card';
import { expectNoAxeViolations } from '../test/axe';

describe('Badge', () => {
  it('caps counts with max', () => {
    render(<Badge tone="danger" emphasis="solid" max={99}>{120}</Badge>);
    expect(screen.getByText('99+')).toHaveAttribute('data-tone', 'danger');
  });

  it('maps tone + emphasis to feedback tokens', () => {
    render(<Badge tone="success">สำเร็จ</Badge>);
    expect(screen.getByText('สำเร็จ').className).toContain('bg-feedback-success-background');
  });
});

describe('Alert', () => {
  it('renders title + body with a decorative icon', () => {
    render(<Alert tone="warning" title="รอตรวจสอบ">เอกสารยังไม่ครบ</Alert>);
    expect(screen.getByText('รอตรวจสอบ')).toBeInTheDocument();
    expect(document.querySelector('[data-slot="alert"] svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('does not set a live-region role unless asked (static alerts are plain content)', () => {
    render(<Alert title="Info" />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('Card', () => {
  it('renders a heading at the requested level', () => {
    render(<Card><CardTitle as="h3">ยอดรวม</CardTitle></Card>);
    expect(screen.getByRole('heading', { level: 3, name: 'ยอดรวม' })).toBeInTheDocument();
  });

  it('is server-renderable (no hooks, no client directive needed)', () => {
    const html = renderToString(
      <Card><CardHeader><CardTitle>T</CardTitle><CardDescription>D</CardDescription></CardHeader><CardContent><Badge>B</Badge><Alert title="A" /></CardContent><CardFooter /></Card>,
    );
    expect(html).toContain('data-slot="card"');
  });

  it('has no axe violations', async () => {
    const { container } = render(
      <Card>
        <CardHeader><CardTitle>Title</CardTitle><CardDescription>Description</CardDescription></CardHeader>
        <CardContent><Badge tone="info">Info</Badge><Alert tone="danger" title="Error" role="alert">Body</Alert></CardContent>
      </Card>,
    );
    await expectNoAxeViolations(container);
  });
});
