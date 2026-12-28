// Batch 7: Table primitives and Pagination, promoted from a product (vaultessed).
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WdsProvider } from '../i18n/provider';
import { expectNoAxeViolations } from '../test/axe';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';
import { Pagination } from './pagination';
import { Label } from './label';

describe('Table primitives', () => {
  const sample = (props: Partial<React.ComponentProps<typeof Table>> = {}) => (
    <Table caption="รายการรายจ่าย" {...props}>
      <TableHeader>
        <TableRow>
          <TableHead>วันที่</TableHead>
          <TableHead className="text-end">จำนวนเงิน</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow aria-selected={true}>
          <TableCell>15 ก.ย. 2569</TableCell>
          <TableCell className="text-end">120.00</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );

  it('is a real table named by a required caption, with column headers', async () => {
    const { container } = render(sample());
    const table = screen.getByRole('table', { name: 'รายการรายจ่าย' });
    expect(within(table).getAllByRole('columnheader').map((h) => h.getAttribute('scope'))).toEqual(['col', 'col']);
    expect(within(table).getAllByRole('cell')).toHaveLength(2);
    await expectNoAxeViolations(container);
  });

  it('hides the caption visually by default and can show it', () => {
    const { rerender } = render(sample());
    expect(screen.getByText('รายการรายจ่าย')).toHaveClass('sr-only');
    rerender(sample({ captionVisible: true }));
    expect(screen.getByText('รายการรายจ่าย')).not.toHaveClass('sr-only');
  });

  it('passes row events and classes through, so a row can be clickable', async () => {
    const onClick = vi.fn();
    render(
      <Table caption="c">
        <TableBody>
          <TableRow onClick={onClick} className="cursor-pointer opacity-60" data-testid="row">
            <TableCell>x</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    await userEvent.click(screen.getByTestId('row'));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('row')).toHaveClass('cursor-pointer', 'opacity-60');
  });
});

describe('Pagination', () => {
  it('shows page x of y and moves between pages', async () => {
    const onPageChange = vi.fn();
    const { container } = render(<Pagination page={2} pageCount={5} onPageChange={onPageChange} summary="21–40 จาก 134" />);
    expect(screen.getByRole('navigation', { name: 'เลขหน้า' })).toBeInTheDocument();
    expect(screen.getByText('21–40 จาก 134')).toBeInTheDocument();
    expect(screen.getByText('หน้า 2 จาก 5')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'หน้าถัดไป' }));
    expect(onPageChange).toHaveBeenLastCalledWith(3);
    await userEvent.click(screen.getByRole('button', { name: 'หน้าก่อนหน้า' }));
    expect(onPageChange).toHaveBeenLastCalledWith(1);
    await expectNoAxeViolations(container);
  });

  it('disables previous on the first page and next on the last', () => {
    const { rerender } = render(<Pagination page={1} pageCount={3} onPageChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'หน้าก่อนหน้า' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'หน้าถัดไป' })).toBeEnabled();
    rerender(<Pagination page={3} pageCount={3} onPageChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'หน้าถัดไป' })).toBeDisabled();
  });

  it('renders nothing for a single page unless a page-size choice is offered', () => {
    const { container, rerender } = render(<Pagination page={1} pageCount={1} onPageChange={() => {}} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<Pagination page={1} pageCount={1} onPageChange={() => {}} pageSizeOptions={[10, 20]} pageSize={10} onPageSizeChange={() => {}} />);
    expect(screen.getByRole('combobox', { name: 'ต่อหน้า' })).toBeInTheDocument();
  });

  it('offers a rows-per-page select only when both options and a handler are given', () => {
    const { rerender } = render(<Pagination page={1} pageCount={3} onPageChange={() => {}} pageSizeOptions={[10, 20]} pageSize={10} />);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    rerender(<Pagination page={1} pageCount={3} onPageChange={() => {}} pageSizeOptions={[10, 20]} pageSize={10} onPageSizeChange={() => {}} />);
    expect(screen.getByRole('combobox', { name: 'ต่อหน้า' })).toHaveTextContent('10');
  });

  it('localizes its strings', () => {
    render(<WdsProvider lang="en"><Pagination page={1} pageCount={4} onPageChange={() => {}} /></WdsProvider>);
    expect(screen.getByRole('navigation', { name: 'Pagination' })).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 4')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeInTheDocument();
  });
});

describe('Label', () => {
  it('names a control through htmlFor and passes className through', async () => {
    const { container } = render(
      <div>
        <Label htmlFor="amount" className="text-text-secondary">ยอดเงิน (บาท)</Label>
        <input id="amount" />
      </div>,
    );
    expect(screen.getByLabelText('ยอดเงิน (บาท)')).toBe(container.querySelector('#amount'));
    expect(screen.getByText('ยอดเงิน (บาท)')).toHaveClass('text-label-md', 'text-text-secondary');
    await expectNoAxeViolations(container);
  });
});
