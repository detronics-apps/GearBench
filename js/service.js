/**
 * How a gearbox is used: hours, knocks, heat and oil. Pure, and importing
 * nothing, because the train model keeps these and js/upkeep.js reads the train.
 */

export const SHOCK = {
  smooth: { label: 'Smooth', factor: 1, note: 'A fan, a conveyor, a turntable.' },
  some: { label: 'Some knocks', factor: 1.25, note: 'A mixer, a machine tool, a bicycle.' },
  heavy: { label: 'Hard knocks', factor: 1.75, note: 'A crusher, a press, anything that jams.' },
};
export const OILS = {
  mineral: { label: 'Mineral oil', factor: 1, years: 2, note: 'The ordinary, cheap choice.' },
  synthetic: { label: 'Synthetic oil', factor: 3, years: 6, note: 'Lasts about three times as long, and likes heat better.' },
  grease: { label: 'Grease', factor: 1, years: 2, note: 'Stays where you put it. For slow or open gears.' },
  dry: { label: 'Nothing', factor: 0, years: 0, note: 'Only for light plastic gears.' },
};
export const createService = () => ({ hoursPerDay: 8, daysPerWeek: 5, shock: 'smooth', temp: 50, oil: 'mineral', firstChange: 500, change: 5000 });

/** The temperature the change interval is given for. Every 10 °C above halves it. */
export const OIL_TEMP = 80;

export function migrateService(raw) {
  const base = createService();
  const within = (key, low, high) => (Number.isFinite(Number(raw?.[key])) && raw[key] !== null && raw[key] !== '' ? Math.max(low, Math.min(high, Number(raw[key]))) : base[key]);
  return {
    hoursPerDay: within('hoursPerDay', 0.1, 24), daysPerWeek: within('daysPerWeek', 0.1, 7),
    shock: Object.hasOwn(SHOCK, String(raw?.shock)) ? raw.shock : base.shock,
    temp: within('temp', -40, 200),
    oil: Object.hasOwn(OILS, String(raw?.oil)) ? raw.oil : base.oil,
    firstChange: within('firstChange', 0, 100000), change: within('change', 1, 100000),
  };
}
