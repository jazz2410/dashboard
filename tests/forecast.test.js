import test from 'node:test';
import assert from 'node:assert/strict';
import { tomorrowForecast } from '../src/lib/forecast.js';

const sample = () => ({
  timezone: 'Pacific/Auckland',
  daily: {
    time: ['2027-01-15', '2027-01-16'],
    temperature_2m_max: [20, 22], temperature_2m_min: [10, 11],
    weather_code: [0, 80], precipitation_probability_max: [5, 70],
    wind_speed_10m_max: [10, 30], uv_index_max: [2, 5],
  },
  hourly: {
    time: ['2027-01-15T12:00', '2027-01-16T06:00', '2027-01-16T09:00', '2027-01-16T12:00', '2027-01-16T15:00', '2027-01-16T18:00', '2027-01-16T21:00'],
    temperature_2m: [20, 12, 16, 21, 22, 18, 14],
    apparent_temperature: [19, 10, 15, 19, 20, 16, 12],
    weather_code: [0, 3, 3, 80, 80, 3, 2],
  },
});

test('tomorrow uses the API local day, daily forecast and that day’s midday feels-like', () => {
  const result = tomorrowForecast(sample());
  assert.equal(result.date, '2027-01-16');
  assert.equal(result.high, 22);
  assert.equal(result.low, 11);
  assert.equal(result.rain, 70);
  assert.equal(result.wind, 30);
  assert.equal(result.uv, 5);
  assert.equal(result.feels, 19);
  assert.equal(result.condition, 'Rain showers');
  assert.equal(result.icon, '☂');
  assert.equal(result.hours.length, 6);
  assert.equal(result.hours[0].time, '06:00');
  assert.equal(result.hours[2].temperature, 21);
});

test('missing or invalid tomorrow data never becomes a zero-degree forecast', () => {
  const oneDay = sample(); oneDay.daily.time = oneDay.daily.time.slice(0, 1);
  const missingHigh = sample(); missingHigh.daily.temperature_2m_max[1] = null;
  const invalidDate = sample(); invalidDate.daily.time[1] = '2027-02-30';
  for (const data of [null, {}, oneDay, missingHigh, invalidDate]) assert.equal(tomorrowForecast(data), null);
});

test('missing midday or optional metrics stay unavailable instead of using today’s values', () => {
  const data = sample();
  data.hourly.apparent_temperature[3] = null;
  data.daily.precipitation_probability_max[1] = null;
  data.daily.wind_speed_10m_max[1] = null;
  data.daily.uv_index_max[1] = null;
  const result = tomorrowForecast(data);
  assert.equal(result.high, 22);
  for (const key of ['feels', 'rain', 'wind', 'uv']) assert.equal(result[key], null);
  delete data.hourly;
  const noHours = tomorrowForecast(data);
  assert.deepEqual(noHours.hours, []);
  assert.equal(noHours.feels, null);
});
