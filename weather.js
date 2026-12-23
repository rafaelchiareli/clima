import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

export const interval = 900;

async function request(url, cancel) {
    const session = new Soup.Session({timeout: 18, user_agent: 'Clima-GNOME/1.0'});
    const msg = Soup.Message.new('GET', url);
    const bytes = await new Promise((resolve, reject) => {
        session.send_and_read_async(msg, GLib.PRIORITY_DEFAULT, cancel, (source, result) => {
            try {
                resolve(source.send_and_read_finish(result));
            } catch (error) {
                reject(error);
            }
        });
    });
    if (msg.status_code !== 200)
        throw new Error('HTTP ' + msg.status_code);
    return JSON.parse(new TextDecoder().decode(bytes.get_data()));
}

export async function search(name, cancel) {
    const data = await request('https://geocoding-api.open-meteo.com/v1/search?language=pt&count=6&name=' +
        encodeURIComponent(name), cancel);
    return data.results ?? [];
}

export function condition(code, day) {
    if (code === 0) return day ? ['☀️', 'Céu limpo'] : ['🌙', 'Céu limpo'];
    if (code === 1 || code === 2)
        return [day ? '🌤️' : '☁️', code === 1 ? 'Poucas nuvens' : 'Parcialmente nublado'];
    if (code === 3) return ['☁️', 'Nublado'];
    if ([45, 48].includes(code)) return ['🌫️', 'Nevoeiro'];
    if ([51, 53, 55, 56, 57].includes(code)) return ['🌦️', 'Garoa'];
    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return ['🌧️', 'Chuva'];
    if ([71, 73, 75, 77, 85, 86].includes(code)) return ['🌨️', 'Neve'];
    if ([95, 96, 99].includes(code)) return ['⛈️', 'Trovoadas'];
    return ['—', 'Condição indisponível'];
}

export function fmt(n, unit = '°') {
    return Number.isFinite(n) ? Math.round(n) + unit : '—';
}

export function parse(data) {
    const {current: c, hourly: h, daily: d} = data;
    if (!Number.isFinite(c.temperature_2m))
        throw new Error('Temperatura indisponível');
    const hour = c.time.slice(0, 13);
    const i = h.time.findIndex(t => t.slice(0, 13) === hour);
    if (i < 0 || h.time.length < i + 6)
        throw new Error('Previsão incompleta');
    return {
        current: c, rain: h.precipitation_probability[i],
        hours: h.time.slice(i + 1, i + 25).map((time, n) => {
            const j = i + 1 + n;
            return {time: time.slice(11, 13) + 'h', temp: h.temperature_2m[j],
                icon: condition(h.weather_code[j], h.is_day[j])[0],
                rain: h.precipitation_probability[j]};
        }),
        days: d.time.map((date, j) => ({
            date, min: d.temperature_2m_min[j], max: d.temperature_2m_max[j],
            rain: d.precipitation_probability_max[j], code: d.weather_code[j],
        })),
    };
}

export function location(settings) {
    return settings.get_value('location').deepUnpack();
}

export function cached(settings) {
    try {
        const value = JSON.parse(settings.get_string('snapshot'));
        if (value.key === JSON.stringify(location(settings)) && value.hours.length >= 5)
            return value;
    } catch {
        // The first run has no saved forecast.
    }
    return null;
}

export async function forecast(settings, cancel) {
    const city = location(settings);
    const url = 'https://api.open-meteo.com/v1/forecast?timezone=auto&forecast_days=7' +
        '&latitude=' + city[1] + '&longitude=' + city[2] +
        '&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day' +
        '&hourly=temperature_2m,weather_code,is_day,precipitation_probability' +
        '&daily=weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max';
    const result = parse(await request(url, cancel));
    result.key = JSON.stringify(city);
    result.saved = Date.now();
    if (!cancel.is_cancelled() && result.key === JSON.stringify(location(settings)))
        settings.set_string('snapshot', JSON.stringify(result));
    return result;
}
