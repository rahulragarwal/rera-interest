import { newId } from './csv';
import type { Payment, Settings } from './types';

/** Made-up example data for trying the app out. The last two are future (projected) payments. */
export function samplePayments(): Payment[] {
  const rows: [string, number, string][] = [
    ['2021-03-15', 500000, 'Booking amount'],
    ['2021-04-20', 1500000, 'On agreement'],
    ['2022-01-10', 1000000, 'Plinth'],
    ['2022-09-05', 1000000, 'Slab 5'],
    ['2023-06-18', 1000000, 'Slab 10'],
    ['2024-08-01', 750000, 'Brickwork'],
    ['2025-07-12', 500000, 'Flooring'],
    ['2027-03-15', 500000, 'Fittings (expected)'],
    ['2027-09-15', 250000, 'On possession (expected)'],
  ];
  return rows.map(([date, amount, description]) => ({ id: newId(), date, amount, description }));
}

export function sampleSettings(base: Settings): Settings {
  return {
    ...base,
    flatName: 'Sample flat',
    plannedPossession: '2023-12-31',
    actualPossession: '2027-12-31',
    endMode: 'today',
  };
}
