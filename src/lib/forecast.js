const number = value => Number.isFinite(value) ? value : null;

function conditions(code) {
  if (code === 0) return { condition: 'Clear skies', icon: '☀' };
  if (code === 1) return { condition: 'Mostly clear', icon: '☀' };
  if (code === 2) return { condition: 'Partly cloudy', icon: '☁' };
  if (code === 3) return { condition: 'Overcast', icon: '☁' };
  if ([45, 48].includes(code)) return { condition: 'Foggy', icon: '☁' };
  if ([51, 53, 55].includes(code)) return { condition: 'Drizzle', icon: '☂' };
  if ([56, 57, 66, 67].includes(code)) return { condition: 'Freezing rain / drizzle', icon: '☂' };
  if ([61, 63, 65].includes(code)) return { condition: 'Rainy', icon: '☂' };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { condition: 'Snowy', icon: '❄' };
  if ([80, 81, 82].includes(code)) return { condition: 'Rain showers', icon: '☂' };
  if ([95, 96, 99].includes(code)) return { condition: 'Thunderstorms', icon: '☂' };
  return { condition: 'Condition unavailable', icon: '—' };
}

// Daily/hourly timestamps already use the selected city's timezone. Never derive
// tomorrow from the browser's date or shift a date-only value into another zone.
export function tomorrowForecast(data) {
  const daily = data?.daily;
  const date = daily?.time?.[1];
  const high = number(daily?.temperature_2m_max?.[1]);
  const low = number(daily?.temperature_2m_min?.[1]);
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)
      || !Number.isFinite(Date.parse(`${date}T12:00:00Z`))
      || new Date(`${date}T12:00:00Z`).toISOString().slice(0, 10) !== date
      || high === null || low === null) return null;
  const times = data?.hourly?.time || [];
  const midday = times.indexOf(`${date}T12:00`);
  const hours = times.flatMap((time, index) => {
    if (typeof time !== 'string' || !time.startsWith(`${date}T`)
        || !['06:00', '09:00', '12:00', '15:00', '18:00', '21:00'].includes(time.slice(11, 16))) return [];
    return [{ time: time.slice(11, 16), temperature: number(data.hourly.temperature_2m?.[index]), icon: conditions(data.hourly.weather_code?.[index]).icon }];
  });
  return {
    date, high, low,
    rain: number(daily.precipitation_probability_max?.[1]),
    wind: number(daily.wind_speed_10m_max?.[1]),
    uv: number(daily.uv_index_max?.[1]),
    feels: midday < 0 ? null : number(data.hourly.apparent_temperature?.[midday]),
    ...conditions(daily.weather_code?.[1]),
    hours,
  };
}
