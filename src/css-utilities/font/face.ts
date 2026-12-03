type Face = {
    family: string;
    style: 'italic' | 'normal';
    url: string;
};


// Fonts are registered through the FontFace API rather than '@font-face'. Chrome rebuilds the faces declared in
// stylesheets whenever a media query flips, so every breakpoint crossed while resizing reloaded each family and
// relaid the whole page out; faces added to 'document.fonts' sit outside the stylesheets and survive it.
const face = (faces: Face[]) => {
    if (typeof document === 'undefined') {
        return;
    }

    let registered = new Set<string>();

    for (let font of document.fonts) {
        // Families with a space come back quoted.
        registered.add(`${font.family.replaceAll('"', '')}/${font.style}`);
    }

    for (let { family, style, url } of faces) {
        // Several bundles can each carry the same font module; the first to run registers it.
        if (registered.has(`${family}/${style}`)) {
            continue;
        }

        document.fonts.add(
            new FontFace(family, `url(${JSON.stringify(url)}) format('woff2')`, { display: 'swap', style, weight: '100 900' })
        );
    }
};


export default face;
