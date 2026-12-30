import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildReportQuery, getReportChartModel } from '../src/features/reports/utils/reportData.js';

describe('Reports frontend data helpers', () => {
  it('sends date bounds only for an applied custom range and omits blank filters', () => {
    assert.deepEqual(buildReportQuery({
      range: '30d',
      startDate: '',
      endDate: '',
      page: 2,
      limit: 20,
      search: '',
      customer: 'Northwind',
    }), {
      range: '30d',
      page: 2,
      limit: 20,
      customer: 'Northwind',
    });
    assert.deepEqual(buildReportQuery({
      range: 'custom',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      page: 1,
      limit: 20,
    }), {
      range: 'custom',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      page: 1,
      limit: 20,
    });
  });

  it('maps each report chart to server-returned aggregate series', () => {
    const sales = getReportChartModel('sales', {
      trend: [{ period: '2026-01-01', grossSales: 100, receivedPayments: 25 }],
    });
    assert.equal(sales.data[0].grossSales, 100);
    assert.equal(sales.data[0].receivedPayments, 25);

    const inventory = getReportChartModel('inventory', {
      trend: [{ period: '2026-01-01', stockInQuantity: 4, stockOutQuantity: 1 }],
    });
    assert.equal(inventory.currency, false);
    assert.equal(inventory.data[0].stockOutQuantity, 1);

    const finance = getReportChartModel('finance', {
      monthly: [{ period: '2026-01-01', receivedIncome: 25, paidExpenses: 10 }],
    });
    assert.equal(finance.data[0].receivedIncome, 25);
    assert.equal(finance.data[0].paidExpenses, 10);
  });

});
