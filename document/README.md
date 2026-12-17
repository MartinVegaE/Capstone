# Documentación del proyecto de título (2025)

Entregables del Capstone de Ingeniería en Informática (Duoc UC, 2025), elaborados por el equipo con Scrum. Describen el sistema **tal como se planificó y entregó en 2025**. El código evolucionó después (autenticación, PostgreSQL, Docker, etc.): para el estado actual, ver el [README](../README.md) y [DEPLOY.md](../DEPLOY.md).

## Requisitos y planificación

| Documento | Contenido |
|-----------|-----------|
| [Historias de Usuario](requisitos/Historias%20de%20Usuario.xlsx) | Backlog con épicas, roles y criterios de aceptación |
| [Release Plan](requisitos/Release%20Plan.docx) | Historias agrupadas en releases, fechas objetivo y criterios de salida |

## Arquitectura

| Documento | Contenido |
|-----------|-----------|
| [Informe Técnico Modelo 4+1](arquitectura/Informe%20T%C3%A9cnico%20Modelo%204%2B1.docx) | Vistas lógica, de procesos, de desarrollo, física y escenarios |

## Procesos de negocio (BPMN)

| Diagrama | Proceso |
|----------|---------|
| [Entrega de materiales](procesos/Entrega%20de%20materiales.png) ([fuente .bpm](procesos/Entrega%20de%20materiales.bpm)) | Salida de material desde bodega a una obra |
| [Proceso de compra de insumos](procesos/Proceso%20de%20compra%20de%20insumos.png) | Solicitud y compra a proveedores |
| [Proceso de ingreso de material](procesos/Proceso%20de%20ingreso%20de%20material.png) | Recepción en bodega con factura o guía |

## Pruebas

| Documento | Contenido |
|-----------|-----------|
| [Plan de Pruebas Ágil](pruebas/Plan%20de%20Pruebas%20%C3%81gil.docx) | Estrategia, alcance y tipos de prueba |
| [Plan de Pruebas](pruebas/Plan%20de%20Pruebas.xlsx) | Casos de prueba con resultado esperado y obtenido |
| [Matriz de Pruebas](pruebas/Matriz%20de%20Pruebas.xlsx) | Trazabilidad entre historias de usuario y casos de prueba |
| [Casos de prueba automatizados](pruebas/Casos%20de%20prueba%20automatizados%20(Selenium).docx) | Escenarios Gherkin y evidencias con Selenium |
| [Evidencias de 30 pruebas](pruebas/Evidencias%20de%2030%20pruebas.xlsx) | Pruebas prioritarias con datos de entrada y resultados |
| [Checklist de Aceptación](pruebas/Checklist%20de%20Aceptaci%C3%B3n.xlsx) | Criterios de aceptación por release |

Las pruebas automatizadas actuales (55 tests de integración del backend) están en [`backend/tests/`](../backend/tests/).

## Usuario y presentación

| Documento | Contenido |
|-----------|-----------|
| [Manual de Usuario](Manual%20de%20Usuario.docx) | Uso del sistema paso a paso, con capturas de la versión 2025 |
| [Presentación Final](Presentaci%C3%B3n%20Final.pdf) | Presentación de cierre ante la comisión |
