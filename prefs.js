import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import {location, search} from './weather.js';

export default class Preferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage();
        const group = new Adw.PreferencesGroup({title: 'Localização',
            description: 'Informe a cidade e pressione Enter. A busca usa o Open-Meteo.'});
        window.add(page);
        page.add(group);
        const current = new Adw.ActionRow({title: 'Cidade selecionada',
            subtitle: location(settings)[0], use_markup: false});
        const entry = new Adw.EntryRow({title: 'Buscar cidade'});
        group.add(current);
        group.add(entry);
        const results = new Adw.PreferencesGroup();
        page.add(results);
        let token;
        let rows = [];
        window.connect('close-request', () => {
            token?.cancel();
            return false;
        });
        entry.connect('entry-activated', async () => {
            token?.cancel();
            const cancel = new Gio.Cancellable();
            token = cancel;
            rows.forEach(row => results.remove(row));
            rows = [];
            const name = entry.text.trim();
            if (name.length < 2) {
                results.title = 'Digite pelo menos duas letras';
                return;
            }
            results.title = 'Buscando…';
            try {
                const cities = await search(name, cancel);
                if (cancel.is_cancelled()) return;
                results.title = cities.length ? 'Selecione a cidade' : 'Nenhuma cidade encontrada';
                for (const city of cities) {
                    const row = new Adw.ActionRow({title: city.name, use_markup: false,
                        subtitle: [city.admin1, city.country].filter(Boolean).join(' · '), activatable: true});
                    row.connect('activated', () => {
                        settings.set_value('location', new GLib.Variant('(sdd)',
                            [city.name, city.latitude, city.longitude]));
                        current.subtitle = city.name;
                        results.title = 'Localização atualizada';
                    });
                    results.add(row);
                    rows.push(row);
                }
            } catch {
                if (!cancel.is_cancelled()) results.title = 'Falha na busca. Confira a conexão.';
            }
        });
    }
}
