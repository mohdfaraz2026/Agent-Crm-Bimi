export const AUTHORIZATION_LETTER_TEMPLATE_NAME = 'Authorization Letter';
export const AUTHORIZATION_LETTER_FRAME_SRC = '/docs/auth-letter/frame.png';
export const DEFAULT_TEMPLATE_FONT_COLOR = '#1a3a6e';
export const DEFAULT_LAYOUT = {
    padding: { top: 75, right: 70, bottom: 50, left: 78 },
    logo: { width: 65, height: 65, marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    stamp: { width: 80, height: 80, marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    signature: { width: 80, height: 80, marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    headerLeft: { width: 160, height: 0, marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    headerRight: { width: 160, height: 0, marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    body: { width: 0, height: 0, marginTop: 14, marginBottom: 0, left: 0, right: 0 },
    footerLeft: { width: 0, height: 0, marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    footerRight: { width: 0, height: 0, marginTop: 0, marginBottom: 0, left: 0, right: 0 },
};

const BODY_EMPTY_STATE = '<span style="color:#ccc;font-style:italic">Letter body will appear here...</span>';

const LAYOUT_SECTIONS = Object.keys(DEFAULT_LAYOUT);

function escapeHtml(value = '') {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

export function escapeAuthorizationLetterText(value = '') {
    return escapeHtml(value);
}

function escapeAttr(value = '') {
    return escapeHtml(value);
}

function toNumber(value, fallback = 0) {
    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue : fallback;
}

function mergeLayout(layout = {}) {
    return LAYOUT_SECTIONS.reduce((mergedLayout, section) => {
        mergedLayout[section] = {
            ...DEFAULT_LAYOUT[section],
            ...(layout?.[section] || {}),
        };
        return mergedLayout;
    }, {});
}

function replacePlaceholders(html, variables = {}) {
    if (!html) return BODY_EMPTY_STATE;

    return Object.entries(variables).reduce((content, [token, value]) => {
        return content.replaceAll(token, value ?? '');
    }, html);
}

function buildHeaderTextStyle(config, textColor) {
    return [
        `width:${toNumber(config.width, 160)}px`,
        'font-size:11px',
        'font-weight:700',
        `color:${textColor}`,
        'line-height:1.5',
        'text-align:center',
        'white-space:pre-line',
        `margin-top:${toNumber(config.marginTop)}px`,
    ].join(';');
}

function buildBodyStyle(config, textColor) {
    return [
        'font-size:12px',
        `color:${textColor}`,
        'line-height:1.75',
        'text-align:justify',
        `width:${toNumber(config.width) ? `${toNumber(config.width)}px` : 'auto'}`,
        `min-height:${toNumber(config.height) ? `${toNumber(config.height)}px` : 'auto'}`,
        `margin-top:${toNumber(config.marginTop, 14)}px`,
        `margin-bottom:${toNumber(config.marginBottom)}px`,
        `margin-left:${toNumber(config.left)}px`,
        `margin-right:${toNumber(config.right)}px`,
    ].join(';');
}

function buildFooterWrapperStyle(config, align) {
    return [
        `text-align:${align}`,
        'min-width:140px',
        `margin-top:${toNumber(config.marginTop)}px`,
        `margin-bottom:${toNumber(config.marginBottom)}px`,
        `margin-left:${toNumber(config.left)}px`,
        `margin-right:${toNumber(config.right)}px`,
    ].join(';');
}

function buildFooterTextStyle(textColor) {
    return [
        'font-size:11px',
        'font-weight:700',
        `color:${textColor}`,
        'white-space:pre-line',
    ].join(';');
}

function buildImageContainerStyle(config, extra = []) {
    return [
        ...extra,
        `margin-top:${toNumber(config.marginTop)}px`,
        `margin-bottom:${toNumber(config.marginBottom)}px`,
        `margin-left:${toNumber(config.left)}px`,
        `margin-right:${toNumber(config.right)}px`,
    ].join(';');
}

function buildImageStyle(config, extra = []) {
    return [
        `width:${toNumber(config.width)}px`,
        `height:${toNumber(config.height)}px`,
        'object-fit:contain',
        ...extra,
    ].join(';');
}

export function normalizeAuthorizationLetterTemplate(template = {}) {
    return {
        templateName: template.templateName || AUTHORIZATION_LETTER_TEMPLATE_NAME,
        headerLeft: template.headerLeft || '',
        headerRight: template.headerRight || '',
        body: template.body || '',
        refNoLabel: template.refNoLabel || 'Ref. No.',
        baseRefNo: template.baseRefNo || 'BIMI19-TS-101',
        footerLeft: template.footerLeft || '',
        footerRight: template.footerRight || '',
        signature: template.signature || '',
        logo: template.logo || '',
        stamp: template.stamp || '',
        fontColor: template.fontColor || DEFAULT_TEMPLATE_FONT_COLOR,
        layout: mergeLayout(template.layout),
    };
}

export function buildAuthorizationLetterHtml(templateInput, variables = {}, options = {}) {
    const template = normalizeAuthorizationLetterTemplate(templateInput);
    const resolvedBody = replacePlaceholders(template.body, variables);
    const L = template.layout;
    const templateTextColor = template.fontColor || DEFAULT_TEMPLATE_FONT_COLOR;
    const frameSrc = options.frameSrc || AUTHORIZATION_LETTER_FRAME_SRC;

    return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8" />
    <style>
        @page {
            margin: 0;
            size: A4 portrait;
        }

        html, body {
            margin: 0;
            padding: 0;
            background: white;
        }

        body {
            font-family: "Times New Roman", serif;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            display: flex;
            justify-content: center;
        }

        .authorization-letter-page {
            width: 100%;
            display: flex;
            justify-content: center;
            background: white;
        }

        .authorization-letter-document {
            width: 620px;
            min-height: 877px;
            position: relative;
            overflow: hidden;
            background: white;
            box-sizing: border-box;
            font-family: "Times New Roman", serif;
        }

        .authorization-letter-frame {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            object-fit: fill;
            pointer-events: none;
            z-index: 0;
        }

        .authorization-letter-content {
            position: relative;
            z-index: 1;
            display: flex;
            flex-direction: column;
            min-height: 100%;
            box-sizing: border-box;
            padding-top: ${toNumber(L.padding.top, 75)}px;
            padding-right: ${toNumber(L.padding.right, 70)}px;
            padding-bottom: ${toNumber(L.padding.bottom, 50)}px;
            padding-left: ${toNumber(L.padding.left, 78)}px;
        }

        .authorization-letter-header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-bottom: 16px;
        }

        .authorization-letter-divider {
            height: 2px;
            background: ${templateTextColor};
            opacity: 0.35;
            margin-bottom: 16px;
        }

        .authorization-letter-date {
            font-size: 12px;
            font-weight: 700;
            color: ${templateTextColor};
            margin-bottom: 12px;
        }

        .authorization-letter-ref {
            font-size: 12px;
            font-weight: 700;
            color: ${templateTextColor};
            margin-bottom: 2px;
        }

        .authorization-letter-title {
            text-align: center;
            font-size: 14px;
            font-weight: 900;
            color: ${templateTextColor};
            letter-spacing: 1px;
            margin-top: 12px;
            margin-bottom: 18px;
            text-transform: uppercase;
        }

        .authorization-letter-body p {
            margin: 0 0 12px;
        }

        .authorization-letter-body strong {
            font-weight: 900;
        }

        .authorization-letter-body ul,
        .authorization-letter-body ol {
            margin: 0 0 12px 24px;
            padding: 0;
        }

        .authorization-letter-body li {
            margin: 0 0 6px;
        }

        .authorization-letter-body h1,
        .authorization-letter-body h2,
        .authorization-letter-body h3,
        .authorization-letter-body h4,
        .authorization-letter-body h5,
        .authorization-letter-body h6 {
            color: ${templateTextColor};
            font-weight: 800;
            line-height: 1.3;
            margin: 0 0 12px;
        }

        .authorization-letter-body h1 { font-size: 24px; }
        .authorization-letter-body h2 { font-size: 20px; }
        .authorization-letter-body h3 { font-size: 18px; }
        .authorization-letter-body h4 { font-size: 16px; }
        .authorization-letter-body h5 { font-size: 14px; }
        .authorization-letter-body h6 { font-size: 13px; }

        .authorization-letter-body blockquote {
            margin: 0 0 12px;
            padding-left: 16px;
            border-left: 3px solid ${templateTextColor};
            opacity: 0.9;
        }

        .authorization-letter-body a {
            color: inherit;
        }

        .authorization-letter-body img {
            max-width: 100%;
            height: auto;
        }

        .authorization-letter-body table {
            width: 100%;
            border-collapse: collapse;
            margin: 0 0 12px;
        }

        .authorization-letter-body th,
        .authorization-letter-body td {
            border: 1px solid rgba(0, 0, 0, 0.18);
            padding: 6px 8px;
            vertical-align: top;
        }

        .authorization-letter-body hr {
            border: 0;
            border-top: 1px solid rgba(0, 0, 0, 0.18);
            margin: 16px 0;
        }

        .authorization-letter-body pre,
        .authorization-letter-body code {
            font-family: "Courier New", monospace;
        }

        .authorization-letter-body pre {
            white-space: pre-wrap;
            background: rgba(0, 0, 0, 0.04);
            border-radius: 6px;
            padding: 10px 12px;
            margin: 0 0 12px;
        }

        .authorization-letter-footer {
            margin-top: 40px;
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
        }

        @media print {
            html, body {
                margin: 0 !important;
                padding: 0 !important;
                background: white !important;
            }

            body {
                display: block;
            }

            .authorization-letter-page {
                display: flex !important;
                justify-content: center !important;
                width: 100% !important;
            }

            .authorization-letter-document {
                width: 196mm !important;
                min-height: 277mm !important;
                max-width: 196mm !important;
                margin: 0 auto !important;
                box-shadow: none !important;
                border: none !important;
            }

            .authorization-letter-content {
                min-height: 277mm !important;
            }
        }
    </style>
</head>
<body>
    <div class="authorization-letter-page">
        <div class="authorization-letter-document">
            <img
                src="${escapeAttr(frameSrc)}"
                class="authorization-letter-frame"
                alt="Frame"
            />

            <div class="authorization-letter-content">
                <div class="authorization-letter-header">
                    <div style="${buildHeaderTextStyle(L.headerLeft, templateTextColor)}">${escapeHtml(template.headerLeft)}</div>

                    <div style="${buildImageContainerStyle(L.logo, ['display:flex', 'flex-direction:column', 'align-items:center'])}">
                        ${template.logo
                            ? `<img src="${escapeAttr(template.logo)}" alt="Logo" style="${buildImageStyle(L.logo)}" />`
                            : '<div style="width:65px;height:65px;border:2px dashed #ccc;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:9px;color:#ccc;">LOGO</div>'}
                    </div>

                    <div style="${buildHeaderTextStyle(L.headerRight, templateTextColor)}">${escapeHtml(template.headerRight)}</div>
                </div>

                <div class="authorization-letter-divider"></div>

                ${(variables['{{ref_no_value}}'] || variables['{{REF_NO}}'] || variables['{{ref_no_var}}']) ? `
                <div class="authorization-letter-ref">
                    ${template.refNoLabel || 'Ref. No.'}: ${variables['{{ref_no_value}}'] || variables['{{REF_NO}}'] || variables['{{ref_no_var}}']}
                </div>` : ''}

                <div class="authorization-letter-date">Date: ${variables['{{date}}'] ?? 'DD.MM.YYYY'}</div>

                <div class="authorization-letter-title">Letter of Authorization</div>

                <div class="authorization-letter-body" style="${buildBodyStyle(L.body, templateTextColor)}">
                    ${resolvedBody}
                </div>

                <div class="authorization-letter-footer">
                    <div style="${buildFooterWrapperStyle(L.footerLeft, 'left')}">
                        <div style="${buildFooterTextStyle(templateTextColor)}">${escapeHtml(template.footerLeft)}</div>
                    </div>

                    <div style="${buildImageContainerStyle(L.stamp, ['position:relative', `min-width:${toNumber(L.stamp.width, 80)}px`, `height:${toNumber(L.stamp.height, 80)}px`])}">
                        ${template.stamp
                            ? `<img src="${escapeAttr(template.stamp)}" alt="Stamp" style="${buildImageStyle(L.stamp, ['opacity:0.85', 'display:block'])}" />`
                            : `<div style="width:${toNumber(L.stamp.width, 80)}px;height:${toNumber(L.stamp.height, 80)}px;border:2px dashed #ccc;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:9px;color:#ccc;">STAMP</div>`}

                        ${template.signature
                            ? `<img src="${escapeAttr(template.signature)}" alt="Signature" style="position:absolute;top:${toNumber(L.signature.marginTop)}px;left:${toNumber(L.signature.left)}px;right:${toNumber(L.signature.right)}px;width:${toNumber(L.signature.width, 110)}px;height:${toNumber(L.signature.height, 40)}px;object-fit:contain;" />`
                            : ''}
                    </div>

                    <div style="${buildFooterWrapperStyle(L.footerRight, 'right')}">
                        <div style="${buildFooterTextStyle(templateTextColor)}">${escapeHtml(template.footerRight)}</div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</body>
</html>`;
}
