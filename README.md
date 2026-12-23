# Clima para GNOME 51

O indicador mostra a temperatura em °C antes do ícone. O menu reúne sensação térmica, umidade, probabilidade de precipitação da hora atual, vento e as cinco horas seguintes. “Abrir previsão completa” inicia o aplicativo GTK 4 e Libadwaita, também disponível como Clima na visão geral do GNOME. Role a faixa horizontal para ver as próximas 24 horas. A previsão diária cobre sete dias.

## Instalação no CachyOS

Use uma sessão GNOME. Se faltarem dependências, instale-as com `sudo pacman -S --needed gnome-shell gjs libsoup3 libadwaita glib2 noto-fonts-emoji`. Na pasta do projeto, execute como usuário comum:

```sh
./install.sh
```

Encerre a sessão, entre novamente e execute:

```sh
gnome-extensions enable clima@rafaelchiareli
```

Clique na engrenagem do menu ou execute `gnome-extensions prefs clima@rafaelchiareli`. Digite a cidade, pressione Enter e escolha um resultado. São Paulo é o padrão. A localização é manual. Ao atualizar o código, repita a instalação e reinicie a sessão.

## Dados

A busca envia o texto digitado ao [geocodificador](https://open-meteo.com/en/docs/geocoding-api) e a previsão envia as coordenadas da cidade escolhida ao [Open-Meteo](https://open-meteo.com/). Dados meteorológicos [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), com arredondamento e tradução dos códigos meteorológicos. Localidades via GeoNames. O serviço gratuito destina-se ao uso não comercial.

A consulta automática ocorre a cada 15 minutos. A última previsão e a cidade ficam no GSettings compartilhado. Sem conexão, confira a data no menu antes de usar a previsão salva. A previsão usa o horário da cidade. A hora de atualização do aplicativo usa o relógio do computador.

## Testes

```sh
glib-compile-schemas --strict schemas
GSETTINGS_BACKEND=memory GSETTINGS_SCHEMA_DIR="$PWD/schemas" gjs -m test.js
```

Acrescente `--online` ao último comando para consultar a previsão e buscar São Paulo.

## Remoção

```sh
gnome-extensions uninstall clima@rafaelchiareli
rm -f "${XDG_DATA_HOME:-$HOME/.local/share}/applications/io.github.rafaelchiareli.Clima.desktop"
```
