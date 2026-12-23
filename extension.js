import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import St from 'gi://St';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {cached, condition, fmt, forecast, interval, location} from './weather.js';

import {paintWeather} from './icons.js';

const center = Clutter.ActorAlign.CENTER;
function label(parent, text = '', style = '', expand = false) {
    const actor = new St.Label({text, style, y_align: center, x_expand: expand});
    parent.add_child(actor);
    return actor;
}

function weatherIcon(parent, size, phase = 0) {
    const area = new St.DrawingArea({style: `width: ${size}px; height: ${size}px;`,
        x_align: center, y_align: center});
    parent.add_child(area);
    area.connect('repaint', () => {
        const cr = area.get_context();
        try {
            const [width, height] = area.get_surface_size();
            const t = St.Settings.get().enable_animations
                ? GLib.get_monotonic_time() / 1e6 + phase : 0;
            paintWeather(cr, width, height, area.glyph, t);
        } finally {
            cr.$dispose();
        }
    });
    return area;
}

function column(parent) {
    const box = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL,
        x_expand: true, x_align: center, style: 'spacing: 5px;'});
    parent.add_child(box);
    const add = (...args) => {
        const actor = label(box, ...args);
        actor.x_align = center;
        return actor;
    };
    add.icon = phase => weatherIcon(box, 32, phase);
    return add;
}

export default class Clima extends Extension {
    enable() {
        this.settings = this.getSettings();
        const button = new PanelMenu.Button(0.5, 'Clima');
        this.button = button;
        this.ui = {};
        const ui = this.ui;
        const panel = new St.BoxLayout();
        button.add_child(panel);
        ui.panel = label(panel, '—°C');
        ui.panelIcon = weatherIcon(panel, 20);
        const menu = button.menu;
        function row() {
            const item = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false});
            item.set_style('min-width: 22em; spacing: 10px;');
            menu.addMenuItem(item);
            return item;
        }
        const header = menu.addAction('', () => {
            menu.close();
            this.openPreferences();
        });
        header.label.x_expand = true;
        header.add_child(new St.Icon({icon_name: 'emblem-system-symbolic', style_class: 'popup-menu-icon'}));
        ui.city = header.label;
        const hero = row();
        const main = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL,
            x_expand: true, style: 'spacing: 3px;'});
        hero.add_child(main);
        ui.temp = label(main, '', 'font-weight: bold; font-size: 2.8em;');
        ui.description = label(main);
        ui.feels = label(main, '', 'font-size: 0.92em;');
        ui.icon = weatherIcon(hero, 76);
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        const metrics = row();
        ui.metrics = ['Umidade', 'Chuva', 'Vento'].map(title => {
            const add = column(metrics);
            add(title, 'font-size: 0.9em;');
            return add('', 'font-weight: bold;');
        });
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        const hourly = row();
        ui.hours = Array.from({length: 5}, (_, i) => {
            const add = column(hourly);
            return [add(), add.icon((i + 1) * 0.35), add('', 'font-weight: bold;')];
        });
        ui.status = label(row(), '', 'font-size: 0.85em;');
        menu.addAction('Abrir previsão completa', () => {
            Gio.Subprocess.new(['gjs', '-m', this.path + '/app.js'], Gio.SubprocessFlags.NONE);
        }, 'go-next-symbolic');
        menu.addAction('Atualizar agora', () => this.update(), 'view-refresh-symbolic');
        const icons = [ui.icon, ...ui.hours.map(hour => hour[1])];
        const redraw = () => {
            if (ui.panelIcon.mapped) ui.panelIcon.queue_repaint();
            for (const actor of icons)
                if (actor.mapped) actor.queue_repaint();
            return GLib.SOURCE_CONTINUE;
        };
        this.syncIcons = () => {
            if (this.iconTimer) GLib.Source.remove(this.iconTimer);
            this.iconTimer = 0;
            redraw();
            if (St.Settings.get().enable_animations && (panel.mapped || menu.isOpen) &&
                ui.panelIcon.visible)
                this.iconTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, redraw);
        };
        panel.connect('notify::mapped', this.syncIcons);
        menu.connect('open-state-changed', this.syncIcons);
        this.motionChanged = St.Settings.get().connect('notify::enable-animations', this.syncIcons);
        Main.panel.addToStatusArea(this.uuid, button);
        this.changed = this.settings.connect('changed::location', () => this.update());
        this.timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, interval, () => {
            this.update();
            return GLib.SOURCE_CONTINUE;
        });
        this.update();
    }

    async update() {
        this.token?.cancel();
        const token = new Gio.Cancellable();
        this.token = token;
        const old = cached(this.settings);
        this.render(old, 'Atualizando…');
        try {
            const data = await forecast(this.settings, token);
            if (!token.is_cancelled())
                this.render(data, 'Open-Meteo');
        } catch {
            if (!token.is_cancelled())
                this.render(old, old ? 'Última previsão salva' : 'Sem dados · verifique a conexão');
        }
    }

    render(data, status) {
        const ui = this.ui;
        const c = data?.current;
        const [icon, description] = condition(c?.weather_code, c?.is_day);
        ui.city.text = location(this.settings)[0];
        ui.temp.text = fmt(c?.temperature_2m, '°C');
        ui.panel.text = c ? ui.temp.text + ' ' : '—°C';
        ui.panelIcon.visible = Boolean(c);
        ui.panelIcon.glyph = icon;
        ui.description.text = c ? description : 'Clima';
        ui.feels.text = 'Sensação de ' + fmt(c?.apparent_temperature, '°C');
        ui.icon.glyph = icon;
        ui.metrics[0].text = fmt(c?.relative_humidity_2m, '%');
        ui.metrics[1].text = fmt(data?.rain, '%');
        ui.metrics[2].text = fmt(c?.wind_speed_10m, ' km/h');
        ui.hours.forEach(([time, glyph, temp], i) => {
            const h = data?.hours[i];
            time.text = h?.time ?? '—';
            glyph.glyph = h?.icon ?? '—';
            temp.text = fmt(h?.temp);
        });
        this.syncIcons();
        ui.status.text = status + (c ? ' · ' + c.time.slice(8, 10) + '/' + c.time.slice(5, 7) + ' ' + c.time.slice(11, 16) : '');
        this.button.accessible_name = [ui.city.text, ui.temp.text, description, status].join(', ');
    }

    disable() {
        this.token.cancel();
        GLib.Source.remove(this.timer);
        this.settings.disconnect(this.changed);
        St.Settings.get().disconnect(this.motionChanged);
        this.button.destroy();
        if (this.iconTimer) GLib.Source.remove(this.iconTimer);
        this.iconTimer = 0;
        this.syncIcons = null;
        this.settings = this.ui = this.button = this.token = null;
    }
}
