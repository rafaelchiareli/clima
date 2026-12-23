import Cairo from 'cairo';

// Os símbolos da previsão salva identificam a cena. O desenho usa uma grade de 64 unidades.
export function paintWeather(cr, width, height, icon, t) {
    const size = Math.min(width, height);
    if (!size) return;
    cr.save();
    cr.translate((width - size) / 2, (height - size) / 2);
    cr.scale(size / 64, size / 64);
    cr.setLineCap(Cairo.LineCap.ROUND);
    const tau = 2 * Math.PI;
    function color(hex, opacity = 1) {
        cr.setSourceRGBA((hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, opacity);
    }
    function line(x, y, u, v, weight) {
        cr.setLineWidth(weight);
        cr.moveTo(x, y);
        cr.lineTo(u, v);
        cr.stroke();
    }
    function dot(x, y, r) {
        cr.arc(x, y, r, 0, tau);
        cr.fill();
    }
    function sun(x, y, r) {
        color(0xffb523);
        for (let i = 0; i < 8; i++) {
            const a = i * tau / 8 + t * 0.4;
            const length = r * (1.85 + 0.13 * Math.sin(4 * a + t * 2));
            const dx = Math.cos(a), dy = Math.sin(a);
            line(x + dx * r * 1.35, y + dy * r * 1.35, x + dx * length, y + dy * length, r * 0.29);
        }
        dot(x, y, r);
        color(0xffdc57);
        dot(x, y - r * 0.1, r * 0.88);
    }
    function cloud(x, y, scale, dark = false) {
        cr.save();
        cr.translate(x, y);
        cr.scale(scale, scale);
        cr.moveTo(-17, 0);
        cr.curveTo(-31, 0, -32, -21, -17, -22);
        cr.curveTo(-13, -40, 13, -40, 16, -19);
        cr.curveTo(31, -20, 32, 0, 18, 0);
        cr.closePath();
        const fill = new Cairo.LinearGradient(0, -35, 0, 0);
        fill.addColorStopRGB(0, ...(dark ? [0.67, 0.75, 0.91] : [1, 1, 1]));
        fill.addColorStopRGB(1, ...(dark ? [0.33, 0.42, 0.62] : [0.69, 0.81, 0.94]));
        cr.setSource(fill);
        cr.fillPreserve();
        color(dark ? 0x52648b : 0x87aacc);
        cr.setLineWidth(1.4);
        cr.stroke();
        cr.restore();
    }
    const storm = icon === '⛈️';
    const snow = icon === '🌨️';
    const drizzle = icon === '🌦️';
    if (icon === '☀️') {
        sun(32, 32, 14);
    } else if (icon === '🌙') {
        color(0xffdb79);
        cr.moveTo(32, 8);
        cr.curveTo(6, 8, -1, 48, 27, 55);
        cr.curveTo(41, 59, 53, 51, 57, 39);
        cr.curveTo(34, 46, 20, 23, 32, 8);
        cr.fill();
        for (const [x, y, phase] of [[45, 15, 0], [36, 28, 2], [55, 26, 4]]) {
            const r = 3.5 + 2 * Math.sin(t * 3 + phase);
            color(0x90beff);
            line(x - r, y, x + r, y, 2);
            line(x, y - r, x, y + r, 2);
        }
    } else if (icon === '🌫️') {
        for (let i = 0; i < 4; i++) {
            const x = 32 + 6 * Math.sin(t * 1.6 + i * 2);
            const y = 16 + i * 11;
            color(i % 2 ? 0x87aacc : 0xc2d7ec);
            line(x - 20, y, x + 20, y, 5);
        }
    } else if (icon === '☁️' || icon === '🌤️') {
        if (icon === '🌤️') sun(42, 21, 10);
        else cloud(37 + 5 * Math.sin(t), 36, 0.72, true);
        cloud(28, 53, 0.89);
    } else if (snow || storm || drizzle || icon === '🌧️') {
        if (drizzle) sun(44, 18, 8);
        const count = drizzle ? 3 : 5;
        for (let i = 0; i < count; i++) {
            if (storm && i === 2) continue;
            const p = (t * (snow ? 0.6 : drizzle ? 1.25 : 2) + i * 0.43 + 0.1) % 1;
            const x = 15 + i * 36 / (count - 1);
            const y = 32 + p * (snow ? 26 : 22);
            color(snow ? 0x73cafa : 0x269df5, Math.min(1, (1 - p) * 4));
            if (snow) dot(x + 3 * Math.sin(t * 3 + i), y, 2.8);
            else line(x - p * 6, y, x - p * 6 - 2, y + (drizzle ? 4 : 8), drizzle ? 3 : 3.8);
        }
        cloud(drizzle ? 28 : 32, 37, drizzle ? 0.82 : 0.94, storm);
        if (storm) {
            const pulse = Math.max(0, 1 - (t % 3) * 1.6);
            color(0xffb510, 0.68 + pulse * 0.32);
            cr.moveTo(32, 26);
            for (const [x, y] of [[44, 26], [35, 40], [43, 40], [23, 62], [29, 46], [21, 46]])
                cr.lineTo(x, y);
            cr.closePath();
            cr.fillPreserve();
            color(0xffef84, pulse);
            cr.fill();
            if (pulse > 0) {
                color(0xffce39, pulse);
                line(17, 43, 9 - 5 * (1 - pulse), 47, 3);
                line(47, 43, 55 + 5 * (1 - pulse), 47, 3);
            }
        }
    } else {
        color(0x96a6b7);
        line(22, 32, 42, 32, 4);
    }
    cr.restore();
}
