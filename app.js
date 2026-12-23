import {paintWeather} from './icons.js';
import Adw from 'gi://Adw?version=1';
import Gtk from 'gi://Gtk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {cached, condition, fmt, forecast, location, interval} from './weather.js';

const dir = Gio.File.new_for_uri(import.meta.url).get_parent().get_path();
const source = Gio.SettingsSchemaSource.new_from_directory(dir + '/schemas',
    Gio.SettingsSchemaSource.get_default(), false);
const settings = new Gio.Settings({settings_schema: source.lookup('org.gnome.shell.extensions.clima', false)});
const app = new Adw.Application({application_id: 'io.github.rafaelchiareli.Clima'});
const weekdays = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

function content(data, status) {
    const page = new Adw.PreferencesPage();
    const icons = [];
    function weatherIcon(glyph, size = 36) {
        const phase = icons.length * 0.35;
        const widget = new Gtk.DrawingArea({content_width: size, content_height: size,
            valign: Gtk.Align.CENTER, halign: Gtk.Align.CENTER});
        widget.set_draw_func((area, cr, width, height) => {
            const t = area.get_settings().gtk_enable_animations
                ? GLib.get_monotonic_time() / 1e6 + phase : 0;
            paintWeather(cr, width, height, glyph, t);
        });
        icons.push(widget);
        return widget;
    }
    const c = data?.current;
    const summary = new Adw.PreferencesGroup({title: location(settings)[0], description: status});
    page.add(summary);
    if (c) {
        const [icon, desc] = condition(c.weather_code, c.is_day);
        const current = new Adw.ActionRow({title: fmt(c.temperature_2m, '°C') + ' · ' + desc,
            subtitle: 'Sensação de ' + fmt(c.apparent_temperature, '°C') + '  ·  Umidade ' +
                fmt(c.relative_humidity_2m, '%') + '  ·  Vento ' + fmt(c.wind_speed_10m, ' km/h')});
        current.add_prefix(weatherIcon(icon, 56));
        summary.add(current);
        const hours = new Adw.PreferencesGroup({title: 'Próximas 24 horas'});
        const scroll = new Gtk.ScrolledWindow({vscrollbar_policy: Gtk.PolicyType.NEVER});
        const strip = new Gtk.Box({spacing: 18, margin_bottom: 12});
        for (const h of data.hours) {
            const col = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 6});
            col.append(new Gtk.Label({label: h.time}));
            col.append(weatherIcon(h.icon));
            col.append(new Gtk.Label({label: fmt(h.temp)}));
            col.append(new Gtk.Label({label: fmt(h.rain, '%')}));
            strip.append(col);
        }
        scroll.set_child(strip);
        hours.add(scroll);
        page.add(hours);
        const daily = new Adw.PreferencesGroup({title: 'Sete dias',
            description: 'Os percentuais indicam a probabilidade de chuva no horário local da cidade.'});
        for (const d of data.days) {
            const date = GLib.DateTime.new_from_iso8601(d.date + 'T12:00:00Z', null);
            const [glyph, name] = condition(d.code, true);
            const row = new Adw.ActionRow({title: weekdays[date.get_day_of_week() - 1] +
                date.format(' · %d/%m'), subtitle: name + ' · ' + fmt(d.rain, '%')});
            row.add_prefix(weatherIcon(glyph));
            row.add_suffix(new Gtk.Label({label: '↓ ' + fmt(d.min) + '   ↑ ' + fmt(d.max)}));
            daily.add(row);
        }
        page.add(daily);
        const preferences = page.get_settings();
        let tick = 0;
        let changed;
        function sync() {
            if (tick) GLib.Source.remove(tick);
            tick = 0;
            const redraw = () => {
                for (const widget of icons) widget.queue_draw();
                return GLib.SOURCE_CONTINUE;
            };
            redraw();
            if (preferences.gtk_enable_animations)
                tick = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, redraw);
        }
        page.connect('map', () => {
            changed = preferences.connect('notify::gtk-enable-animations', sync);
            sync();
        });
        page.connect('unmap', () => {
            preferences.disconnect(changed);
            if (tick) GLib.Source.remove(tick);
            tick = 0;
        });
    }
    const credit = new Adw.PreferencesGroup();
    credit.add(Gtk.LinkButton.new_with_label('https://open-meteo.com/', 'Dados meteorológicos do Open-Meteo'));
    page.add(credit);
    return page;
}

app.connect('activate', () => {
    if (app.active_window) {
        app.active_window.present();
        return;
    }
    const win = new Adw.ApplicationWindow({application: app, title: 'Clima',
        default_width: 540, default_height: 740});
    const view = new Adw.ToolbarView();
    const header = new Adw.HeaderBar();
    const refresh = new Gtk.Button({icon_name: 'view-refresh-symbolic', tooltip_text: 'Atualizar'});
    header.pack_end(refresh);
    view.add_top_bar(header);
    win.content = view;
    let token;
    async function update(force = false) {
        token?.cancel();
        const cancel = new Gio.Cancellable();
        token = cancel;
        const old = cached(settings);
        function show(data, status) {
            const time = data ? GLib.DateTime.new_from_unix_local(Math.floor(data.saved / 1000)).format(' · %d/%m %H:%M') : '';
            view.content = content(data, status + time);
        }
        if (!force && old && Date.now() - old.saved < interval * 1000) {
            show(old, 'Atualizado');
            return;
        }
        show(old, 'Atualizando…');
        try {
            const data = await forecast(settings, cancel);
            if (!cancel.is_cancelled()) show(data, 'Atualizado');
        } catch {
            if (!cancel.is_cancelled()) show(old, old ? 'Última previsão salva' : 'Sem dados. Verifique a conexão.');
        }
    }
    refresh.connect('clicked', () => update(true));
    const changed = settings.connect('changed::location', () => update());
    const timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, interval, () => {
        update();
        return GLib.SOURCE_CONTINUE;
    });
    win.connect('close-request', () => {
        token?.cancel();
        settings.disconnect(changed);
        GLib.Source.remove(timer);
        return false;
    });
    update();
    win.present();
});
app.run([]);
