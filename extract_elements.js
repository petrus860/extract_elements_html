/**
 * Script para extraer elementos con textos, números y tooltips
 * Formato optimizado para Excel: TEXTO | JS_SELECTOR | TIENE_ID
 * Ejecutar en la consola del navegador (F12 -> Console)
 *
 * USO:
 *   extraer('#mi-selector')                    → Extrae elementos de un selector específico
 *   extraer('#selector1', '#selector2')        → Extrae de múltiples selectores
 *   copiar()                                   → Copia los resultados al portapapeles
 *   exportToExcel()                            → Intenta descargar como CSV
 */

(function() {
    // Función para obtener el selector CSS único de un elemento
    // Genera selectores MÍNIMOS - solo tag + nth-child cuando es necesario
    function getUniqueSelector(element) {
        if (!element || element === document.body) return 'body';

        let path = [];
        let current = element;
        let shadowPath = [];

        while (current && current !== document.body && current !== document) {
            // Solo usar el tagName (sin clases)
            let selector = current.tagName.toLowerCase();

            // Si tiene ID, usarlo y terminar (el ID es único)
            if (current.id) {
                selector = '#' + current.id;
                path.unshift(selector);
                break;
            }

            const parent = current.parentElement || (current.parentNode && current.parentNode.host ? null : current.parentNode);

            // Calcular nth-child basado en TODOS los hijos, no solo los del mismo tag
            if (parent) {
                const allChildren = Array.from(parent.children);
                const index = allChildren.indexOf(current) + 1;

                // Solo añadir nth-child si hay más de un hijo O si el tag se repite
                const sameTagSiblings = allChildren.filter(c => c.tagName === current.tagName);
                if (sameTagSiblings.length > 1 || allChildren.length > 1) {
                    // Verificar si necesitamos nth-child para distinguir
                    const firstMatch = parent.querySelector(`:scope > ${selector}`);
                    if (firstMatch !== current) {
                        selector += `:nth-child(${index})`;
                    }
                }
            }

            path.unshift(selector);

            // Verificar si estamos saliendo de un Shadow DOM
            if (current.parentNode && current.parentNode.host) {
                shadowPath.unshift({
                    innerPath: path.join(' > '),
                    host: current.parentNode.host
                });
                path = [];
                current = current.parentNode.host;
                continue;
            }

            current = current.parentElement;
        }

        // Si hay Shadow DOM, generar código JavaScript que lo atraviese
        if (shadowPath.length > 0) {
            let jsCode = path.length > 0 ? `document.querySelector("${path.join(' > ')}")` : 'document';

            shadowPath.forEach(shadow => {
                if (jsCode === 'document') {
                    jsCode = `document.querySelector("${shadow.innerPath}")`;
                } else {
                    jsCode += `.shadowRoot.querySelector("${shadow.innerPath}")`;
                }
            });

            return jsCode;
        }

        return path.join(' > ');
    }

    // Función para generar el código JavaScript completo para acceder al elemento
    function getJSSelector(element) {
        const selector = getUniqueSelector(element);

        // Si ya es código JS (contiene shadowRoot), devolverlo tal cual
        if (selector.includes('shadowRoot') || selector.startsWith('document.querySelector')) {
            return selector;
        }

        // Si es un selector CSS normal, envolverlo en querySelector
        return `document.querySelector("${selector}")`;
    }

    // Función para obtener todo el texto relevante de un elemento
    function getTextContent(element) {
        // Texto directo del elemento
        const directText = Array.from(element.childNodes)
            .filter(node => node.nodeType === Node.TEXT_NODE)
            .map(node => node.textContent.trim())
            .filter(text => text)
            .join(' ');

        // Tooltips y atributos
        const title = element.getAttribute('title') || '';
        const ariaLabel = element.getAttribute('aria-label') || '';
        const tooltip = element.getAttribute('data-tooltip') ||
                       element.getAttribute('matTooltip') ||
                       element.getAttribute('ng-reflect-message') ||
                       element.getAttribute('data-original-title') || '';
        const placeholder = element.getAttribute('placeholder') || '';
        const value = element.value || '';

        // Combinar todos los textos encontrados
        return [directText, title, ariaLabel, tooltip, placeholder, value]
            .filter(t => t)
            .join(' | ') || '';
    }

    // Función para recorrer elementos incluyendo Shadow DOM
    function traverseElement(element, results) {
        if (!element) return;

        const text = getTextContent(element);

        if (text) {
            const jsSelector = getJSSelector(element);
            results.push({
                texto: text.replace(/\t/g, ' ').replace(/\n/g, ' ').replace(/\r/g, '').trim(),
                jsSelector: jsSelector,
                tieneId: element.id ? 'SI' : 'NO'
            });
        }

        // Recorrer Shadow DOM si existe
        if (element.shadowRoot) {
            Array.from(element.shadowRoot.children).forEach(child => traverseElement(child, results));
        }

        // Recorrer hijos normales
        Array.from(element.children).forEach(child => traverseElement(child, results));
    }

    // Función para exportar a Excel (formato CSV con punto y coma)
    function exportToExcel(results) {
        const headers = ['TEXTO', 'JS_SELECTOR', 'TIENE_ID'];
        const rows = results.map(item => [
            item.texto,
            item.jsSelector,
            item.tieneId
        ].join(';'));

        const csv = [headers.join(';'), ...rows].join('\n');

        // Método 1: Intentar descargar archivo
        try {
            const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = 'elementos_extraidos_' + new Date().toISOString().slice(0, 10) + '.csv';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            console.log('✅ Archivo descargado');
        } catch(e) {
            console.log('⚠️ No se pudo descargar automáticamente');
        }

        // Método 2: Copiar al portapapeles
        navigator.clipboard.writeText(csv).then(() => {
            console.log('✅ COPIADO AL PORTAPAPELES - Pega directamente en Excel con Ctrl+V');
        }).catch(() => {
            // Método 3: Mostrar en consola para copiar manualmente
            console.log('\n📋 COPIA TODO EL TEXTO ENTRE LAS LÍNEAS ════════════════════');
            console.log('════════════════════════════════════════════════════════════');
            console.log(csv);
            console.log('════════════════════════════════════════════════════════════');
            console.log('📋 Haz clic derecho en el texto → "Copy string contents"');
            console.log('   Luego pega en Excel con Ctrl+V');
        });
    }

    // Función para copiar al portapapeles (delimitador ;)
    function copiarAlPortapapeles() {
        const headers = ['TEXTO', 'JS_SELECTOR', 'TIENE_ID'];
        const rows = window.extractedElements.map(item => [
            item.texto,
            item.jsSelector,
            item.tieneId
        ].join(';'));
        const csv = [headers.join(';'), ...rows].join('\n');

        navigator.clipboard.writeText(csv).then(() => {
            console.log('✅ COPIADO! Ahora pega en Excel con Ctrl+V');
        }).catch(() => {
            console.log(csv);
            console.log('\n⬆️ Selecciona el texto de arriba, clic derecho → Copy');
        });
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // FUNCIÓN PRINCIPAL - Acepta uno o más selectores como parámetros
    // ═══════════════════════════════════════════════════════════════════════════
    function extraer(...selectores) {
        // Si no se pasan selectores, usar uno por defecto
        if (selectores.length === 0) {
            console.log('⚠️ Uso: extraer("#mi-selector") o extraer("#selector1", "#selector2")');
            console.log('   Ejemplo: extraer("#afeCont > afe-mfe-element-component")');
            return [];
        }

        const allResults = [];

        selectores.forEach((selector, index) => {
            console.log(`\n🔍 [${index + 1}/${selectores.length}] Buscando: ${selector.substring(0, 50)}...`);

            let rootElement = document.querySelector(selector);

            // Si no se encuentra, intentar atravesar Shadow DOMs
            if (!rootElement) {
                console.log('   ⚠️ Buscando en Shadow DOMs...');
                const selectorParts = selector.split(' > ');
                let currentRoot = document;

                for (const part of selectorParts) {
                    let found = currentRoot.querySelector(part);
                    if (!found && currentRoot.shadowRoot) {
                        found = currentRoot.shadowRoot.querySelector(part);
                    }
                    if (found) {
                        currentRoot = found;
                        if (found.shadowRoot) {
                            currentRoot = found.shadowRoot;
                        }
                    }
                }

                if (currentRoot !== document) {
                    rootElement = currentRoot;
                }
            }

            if (!rootElement) {
                console.log(`   ❌ No encontrado: ${selector.substring(0, 50)}...`);
                return;
            }

            console.log('   ✅ Elemento encontrado');

            const results = [];
            traverseElement(rootElement, results);
            allResults.push(...results);
            console.log(`   📦 ${results.length} elementos extraídos`);
        });

        if (allResults.length > 0) {
            console.log(`\n✅ TOTAL: ${allResults.length} elementos encontrados\n`);

            // Generar CSV para mostrar
            const headers = ['TEXTO', 'JS_SELECTOR', 'TIENE_ID'];
            const csvRows = allResults.map(item => [item.texto, item.jsSelector, item.tieneId].join(';'));
            const csvOutput = [headers.join(';'), ...csvRows].join('\n');

            // Mostrar en consola
            console.log('📋 DATOS EN FORMATO CSV (delimitador ;):');
            console.log('════════════════════════════════════════════════════════════');
            console.log(csvOutput);
            console.log('════════════════════════════════════════════════════════════');

            // Guardar en variable global
            window.extractedElements = allResults;

            console.log('\n📥 Para exportar ejecuta: copiar() o exportToExcel()');
        } else {
            console.log('⚠️ No se encontraron elementos con texto');
        }

        return allResults;
    }

    // Hacer funciones disponibles globalmente
    window.extraer = extraer;
    window.extractedElements = [];
    window.exportToExcel = () => exportToExcel(window.extractedElements);
    window.copiar = () => copiarAlPortapapeles();

    // Mostrar instrucciones
    console.log('═'.repeat(60));
    console.log('📦 SCRIPT DE EXTRACCIÓN DE ELEMENTOS CARGADO');
    console.log('═'.repeat(60));
    console.log('');
    console.log('USO:');
    console.log('  extraer("#mi-selector")');
    console.log('  extraer("#selector1", "#selector2")');
    console.log('');
    console.log('EJEMPLOS:');
    console.log('  extraer("#afeCont")');
    console.log('  extraer("div.container", "section.main")');
    console.log('  extraer("#afeCont > afe-mfe-element-component > sgt-certo-mfehome")');
    console.log('');
    console.log('EXPORTAR:');
    console.log('  copiar()        → Copia al portapapeles');
    console.log('  exportToExcel() → Descarga CSV');
    console.log('═'.repeat(60));

})();
