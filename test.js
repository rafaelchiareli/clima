import Cairo from 'cairo';
import {paintWeather} from './icons.js';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {parse, fmt, condition, cached, location, forecast, search} from './weather.js';

function check(ok, label) {
    if (!ok) throw new Error(label);
}
if (GLib.getenv("GSETTINGS_BACKEND") !== "memory") throw new Error("Execute com GSETTINGS_BACKEND=memory");
function frame(icon, seconds, size) {
    const [file, stream] = Gio.File.new_tmp('clima-XXXXXX');
    stream.close(null);
    const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, size, size);
    const cr = new Cairo.Context(surface);
    try {
        paintWeather(cr, size, size, icon, seconds);
        surface.writeToPNG(file.get_path());
        return GLib.compute_checksum_for_data(GLib.ChecksumType.SHA256, file.load_contents(null)[1]);
    } finally {
        cr.$dispose();
        file.delete(null);
    }
}
for (const code of [0, 1, 3, 45, 51, 61, 71, 95]) {
    for (const day of [true, false]) {
        const [icon] = condition(code, day);
        for (const size of [20, 76])
            check(frame(icon, 0, size) !== frame(icon, 0.23, size), 'Animação ' + icon);
    }
}
check(frame('—', 0, 20) === frame('—', 1, 20), 'Sem previsão');
const settings = new Gio.Settings({schema_id: 'org.gnome.shell.extensions.clima'});
const time = Array.from({length: 48}, (_, i) => '2026-12-' + (21 + Math.floor(i/24)) +
    'T' + String(i % 24).padStart(2, '0') + ':00');
const fixture = {
    current: {time: '2026-12-21T23:45', temperature_2m: 26.4, weather_code: 0, is_day: 0},
    hourly: {time, temperature_2m: time.map(() => 20), is_day: time.map(() => 0),
        weather_code: time.map(() => 0), precipitation_probability: time.map((_, i) => i)},
    daily: {time: ['2026-12-21'], weather_code: [2], temperature_2m_min: [17],
        temperature_2m_max: [29], precipitation_probability_max: [70]},
};
const parsed = parse(fixture);
check(parsed.hours.length === 24 && parsed.hours[0].time === '00h', 'Virada de dia');
check(parsed.rain === 23 && parsed.hours[0].rain === 24, 'Probabilidade de chuva');
check(parsed.days[0].max === 29 && parsed.hours[0].icon === '🌙', 'Previsão');
check(condition(95, true)[0] === '⛈️' && condition(0, true)[0] === '☀️', 'Códigos WMO');
check(fmt(null) === '—' && fmt(26.4, '°C') === '26°C', 'Unidades');
check(cached(settings) === null, 'Primeira execução');
settings.set_string('snapshot', JSON.stringify({...parsed, key: JSON.stringify(location(settings))}));
check(cached(settings).rain === 23, 'Cache');
settings.set_value('location', new GLib.Variant('(sdd)', ['Outra', 1, 2]));
check(!cached(settings), 'Troca de cidade');
if (ARGV.includes('--online')) {
    settings.reset('location');
    print((await forecast(settings, new Gio.Cancellable())).current.time);
    print((await search('São Paulo', new Gio.Cancellable()))[0].name);
}
print('Testes concluídos');
