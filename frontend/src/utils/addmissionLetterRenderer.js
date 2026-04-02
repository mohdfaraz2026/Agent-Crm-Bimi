export const ADDMISSION_LETTER_TEMPLATE_NAME = 'Addmission Letter';
export const DEFAULT_ADDMISSION_FONT_COLOR = '#1a1a1a';
export const DEFAULT_ADDMISSION_LAYOUT = {
    topContent: {
        instituteName: '',
        contactLine1: '',
        contactLine2: '',
        refLabel: '',
        issuedOnLabel: '',
        issuedOnSuffix: '',
        letterTitle: '',
    },
    instituteNameStyle: { fontSize: 14, marginTop: 8, marginBottom: 0, letterSpacing: 0 },
    contactStyle: { fontSize: 10, marginTop: 4, marginBottom: 0, lineHeight: 12 },
    metaStyle: { fontSize: 17, marginTop: 24, marginBottom: 0, lineHeight: 10 },
    titleStyle: { fontSize: 40, marginTop: 72, marginBottom: 32, letterSpacing: 0 },
    padding: { top: 54, right: 52, bottom: 56, left: 52 },
    logo: { width: 78, height: 78, marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    stamp: { width: 96, height: 96, marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    signature: { width: 190, height: 56, marginTop: 16, marginBottom: 0, left: -50, right: 0 },
    headerLeft: { width: 190, height: 0, fontSize: 11, marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    headerRight: { width: 220, height: 0, fontSize: 11, marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    body: { width: 0, height: 0, fontSize: 16, marginTop: 14, marginBottom: 0, left: 0, right: 0 },
    footerLeft: { width: 0, height: 0, fontSize: 17, marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    footerRight: { width: 0, height: 0, fontSize: 17, marginTop: 0, marginBottom: 0, left: 0, right: 0 },
};

const BODY_EMPTY_STATE = '<span style="color:#a3a3a3;font-style:italic">Letter body will appear here...</span>';
const LAYOUT_SECTIONS = Object.keys(DEFAULT_ADDMISSION_LAYOUT);

function escapeHtml(value = '') {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function escapeAttr(value = '') {
    return escapeHtml(value);
}

function toNumber(value, fallback = 0) {
    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue : fallback;
}

function mergeLayout(layout = {}) {
    const mergedLayout = { ...(layout || {}) };
    LAYOUT_SECTIONS.forEach((section) => {
        mergedLayout[section] = {
            ...DEFAULT_ADDMISSION_LAYOUT[section],
            ...(layout?.[section] || {}),
        };
    });
    return mergedLayout;
}

function replacePlaceholders(html, variables = {}) {
    if (!html) return BODY_EMPTY_STATE;

    return Object.entries(variables).reduce((content, [token, value]) => {
        return content.replaceAll(token, value ?? '');
    }, html);
}

function resolveToken(variables = {}, token, fallback = '') {
    if (!token) return fallback;
    return variables[token] ?? variables[token.toLowerCase()] ?? variables[token.toUpperCase()] ?? fallback;
}

function buildHeaderTextStyle(config, textColor) {
    return [
        `width:${toNumber(config.width, 180)}px`,
        `font-size:${toNumber(config.fontSize, 11)}px`,
        'font-weight:700',
        `color:${textColor}`,
        'line-height:1.25',
        'text-align:center',
        'white-space:pre-line',
        `margin-top:${toNumber(config.marginTop)}px`,
        `margin-left:${toNumber(config.left)}px`,
        `margin-right:${toNumber(config.right)}px`,
    ].join(';');
}

function buildBodyStyle(config, textColor) {
    return [
        `font-size:${toNumber(config.fontSize, 16)}px`,
        `color:${textColor}`,
        'line-height:1.48',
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

function buildFooterTextStyle(config, textColor) {
    return [
        `font-size:${toNumber(config.fontSize, 17)}px`,
        'font-weight:700',
        `color:${textColor}`,
        'white-space:pre-line',
        'line-height:1.24',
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

export function normalizeAddmissionLetterTemplate(template = {}) {
    return {
        templateName: template.templateName || ADDMISSION_LETTER_TEMPLATE_NAME,
        headerLeft: template.headerLeft || '',
        headerRight: template.headerRight || '',
        body: template.body || '',
        footerLeft: template.footerLeft || '',
        footerRight: template.footerRight || '',
        signature: template.signature || '',
        logo: template.logo || '',
        stamp: template.stamp || '',
        fontColor: template.fontColor || DEFAULT_ADDMISSION_FONT_COLOR,
        layout: mergeLayout(template.layout),
    };
}

export function buildAddmissionLetterHtml(templateInput, variables = {}, options = {}) {
    const template = normalizeAddmissionLetterTemplate(templateInput);
    const resolvedBody = replacePlaceholders(template.body, variables);
    const L = template.layout;
    const templateTextColor = template.fontColor || DEFAULT_ADDMISSION_FONT_COLOR;
    const topContent = {
        ...DEFAULT_ADDMISSION_LAYOUT.topContent,
        ...(L.topContent || {}),
        ...(options.topContent || {}),
    };
    const instituteName = topContent.instituteName || '';
    const contactLine = topContent.contactLine1 || '';
    const contactLine2 = topContent.contactLine2 || '';
    const letterTitle = topContent.letterTitle || '';
    const refLabel = topContent.refLabel || '';
    const issuedOnLabel = topContent.issuedOnLabel || '';
    const issuedOnSuffix = topContent.issuedOnSuffix || '';
    const hexNo = resolveToken(variables, '{{ref_no}}') || resolveToken(variables, '{{hex_no}}', '');
    const toDate = resolveToken(variables, '{{to_date}}', '');
    const metaMarginTopRaw = toNumber(L.metaStyle.marginTop, 24);
    const metaMarginTop = metaMarginTopRaw > 0 ? metaMarginTopRaw - 25 : metaMarginTopRaw;

    return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8" />
    <style>
        @page { margin: 0; size: A4 portrait; }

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

        .addmission-letter-page {
            width: 100%;
            display: flex;
            justify-content: center;
            background: white;
        }

        .addmission-letter-document {
            width: 620px;
            min-height: 877px;
            box-sizing: border-box;
            background: white;
            font-family: "Times New Roman", serif;
        }

        .addmission-letter-content {
            min-height: 877px;
            box-sizing: border-box;
            padding-top: ${toNumber(L.padding.top, 54)}px;
            padding-right: ${toNumber(L.padding.right, 52)}px;
            padding-bottom: ${toNumber(L.padding.bottom, 56)}px;
            padding-left: ${toNumber(L.padding.left, 52)}px;
        }

        .addmission-letter-header {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 8px;
        }

        .addmission-letter-institute-name {
            text-align: center;
            margin-top: ${toNumber(L.instituteNameStyle.marginTop, 8)}px;
            margin-bottom: ${toNumber(L.instituteNameStyle.marginBottom, 0)}px;
            font-size: ${toNumber(L.instituteNameStyle.fontSize, 14)}px;
            font-weight: 700;
            letter-spacing: ${toNumber(L.instituteNameStyle.letterSpacing, 0)}px;
            color: ${templateTextColor};
            white-space: pre-line;
        }

        .addmission-letter-divider {
            margin-top: 7px;
            height: 2px;
            background: #d66f7f;
            opacity: 0.95;
        }

        .addmission-letter-contact {
            margin-top: ${toNumber(L.contactStyle.marginTop, 4)}px;
            margin-bottom: ${toNumber(L.contactStyle.marginBottom, 0)}px;
            text-align: center;
            font-size: ${toNumber(L.contactStyle.fontSize, 10)}px;
            font-weight: 700;
            line-height: ${Math.max(1, toNumber(L.contactStyle.lineHeight, 12) / 10)};
            color: #3a3a3a;
            white-space: pre-line;
        }

        .addmission-letter-meta {
            margin-top: ${metaMarginTop}px;
            margin-bottom: ${toNumber(L.metaStyle.marginBottom, 0)}px;
            font-size: ${toNumber(L.metaStyle.fontSize, 17)}px;
            color: ${templateTextColor};
            line-height: ${Math.max(1, toNumber(L.metaStyle.lineHeight, 10) / 10)};
            white-space: pre-line;
        }

        .addmission-letter-meta-line {
            margin: 0;
            line-height: 1;
        }

        .addmission-letter-meta-line + .addmission-letter-meta-line {
            margin-top: 0px;
        }

        .addmission-letter-title {
            text-align: center;
            margin-top: ${toNumber(L.titleStyle.marginTop, 72)}px;
            margin-bottom: ${toNumber(L.titleStyle.marginBottom, 32)}px;
            font-size: ${toNumber(L.titleStyle.fontSize, 40)}px;
            font-weight: 700;
            color: ${templateTextColor};
            letter-spacing: ${toNumber(L.titleStyle.letterSpacing, 0)}px;
            white-space: pre-line;
        }

        .addmission-letter-body p {
            margin: 0 0 12px;
        }

        .addmission-letter-body strong {
            font-weight: 900;
        }

        .addmission-letter-body em {
            font-style: italic;
            text-decoration: underline;
        }

        .addmission-letter-body ul,
        .addmission-letter-body ol {
            margin: 0 0 12px 24px;
            padding: 0;
        }

        .addmission-letter-body li {
            margin: 0 0 6px;
        }

        .addmission-letter-footer {
            margin-top: 48px;
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
            gap: 18px;
        }

        @media print {
            html, body {
                margin: 0 !important;
                padding: 0 !important;
                background: white !important;
            }

            body { display: block; }

            .addmission-letter-page {
                display: flex !important;
                justify-content: center !important;
                width: 100% !important;
            }

            .addmission-letter-document {
                width: 196mm !important;
                min-height: 277mm !important;
                max-width: 196mm !important;
                margin: 0 auto !important;
            }

            .addmission-letter-content {
                min-height: 277mm !important;
            }
        }
    </style>
</head>
<body>
    <div class="addmission-letter-page">
        <div class="addmission-letter-document">
            <div class="addmission-letter-content">
                <div class="addmission-letter-header">
                    <div style="${buildHeaderTextStyle(L.headerLeft, templateTextColor)}">${escapeHtml(template.headerLeft)}</div>

                    <div style="${buildImageContainerStyle(L.logo, ['display:flex', 'align-items:center', 'justify-content:center'])}">
                        ${template.logo
                            ? `<img src="${escapeAttr(template.logo)}" alt="Logo" style="${buildImageStyle(L.logo)}" />`
                            : '<div style="width:78px;height:78px;border:2px dashed #ccc;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:9px;color:#aaa;">LOGO</div>'}
                    </div>

                    <div style="${buildHeaderTextStyle(L.headerRight, templateTextColor)}">${escapeHtml(template.headerRight)}</div>
                </div>

                <div class="addmission-letter-institute-name">${escapeHtml(instituteName)}</div>
                <div class="addmission-letter-divider"></div>
                <div class="addmission-letter-contact">${escapeHtml(contactLine)}${contactLine2 ? `<br/>${escapeHtml(contactLine2)}` : ''}</div>

                <div class="addmission-letter-meta">
                    <div class="addmission-letter-meta-line">${escapeHtml(refLabel)}${refLabel && hexNo ? ' ' : ''}${hexNo ? `<strong>${escapeHtml(hexNo)}</strong>` : ''}</div>
                    <div class="addmission-letter-meta-line">${escapeHtml(issuedOnLabel)}${issuedOnLabel && toDate ? ' ' : ''}${escapeHtml(toDate)}${toDate && issuedOnSuffix ? ' ' : ''}${escapeHtml(issuedOnSuffix)}</div>
                </div>

                <div class="addmission-letter-title">${escapeHtml(letterTitle)}</div>

                <div class="addmission-letter-body" style="${buildBodyStyle(L.body, templateTextColor)}">
                    ${resolvedBody}
                </div>

                <div class="addmission-letter-footer">
                    <div style="${buildFooterWrapperStyle(L.footerLeft, 'left')}">
                        <div style="${buildFooterTextStyle(L.footerLeft, templateTextColor)}">${escapeHtml(template.footerLeft)}</div>
                    </div>

                    <div style="${buildImageContainerStyle(L.stamp, ['position:relative', `min-width:${toNumber(L.stamp.width, 96)}px`, `height:${toNumber(L.stamp.height, 96)}px`])}">
                        ${template.stamp
                            ? `<img src="${escapeAttr(template.stamp)}" alt="Stamp" style="${buildImageStyle(L.stamp, ['opacity:0.75', 'display:block'])}" />`
                            : `<div style="width:${toNumber(L.stamp.width, 96)}px;height:${toNumber(L.stamp.height, 96)}px;border:2px dashed #ccc;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:9px;color:#aaa;">STAMP</div>`}

                        ${template.signature
                            ? `<img src="${escapeAttr(template.signature)}" alt="Signature" style="position:absolute;top:${toNumber(L.signature.marginTop)}px;left:${toNumber(L.signature.left)}px;right:${toNumber(L.signature.right)}px;width:${toNumber(L.signature.width, 190)}px;height:${toNumber(L.signature.height, 56)}px;object-fit:contain;" />`
                            : `<div style="position:absolute;top:${toNumber(L.signature.marginTop)}px;left:${toNumber(L.signature.left)}px;width:${toNumber(L.signature.width, 190)}px;height:${toNumber(L.signature.height, 56)}px;border:1px dashed #ccc;border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:9px;color:#aaa;">Signature</div>`}
                    </div>

                    <div style="${buildFooterWrapperStyle(L.footerRight, 'right')}">
                        <div style="${buildFooterTextStyle(L.footerRight, templateTextColor)}">${escapeHtml(template.footerRight)}</div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</body>
</html>`;
}
