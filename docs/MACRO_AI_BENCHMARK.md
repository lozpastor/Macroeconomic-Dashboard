# Macro AI: evaluación reproducible de análisis y conversaciones

## Ejecución

Desde `apps/web`: `npm test -- --reporter=dot`. El benchmark carga la instantánea del repositorio y aplica los mismos backfills oficiales que la web. No consume inferencia ni cuota externa. Los resultados del 27 de diciembre de 2026 corresponden a esta instantánea y a la ejecución local, no a llamadas reales a Cloudflare.

| Familia | Casos | Resultado |
| --- | ---: | --- |
| Consultas numéricas, en lenguaje natural | 4.320 | 0 errores |
| Conversaciones de 3 turnos, 120 pares | 360 turnos | 0 errores |
| Comercio por productos, países × flujos × años | 1.080 | 0 errores |
| Total de las tres familias | 5.760 | 0 errores |

Las 4.320 consultas cruzan 16 países, 15 indicadores, dos intervalos (2005–14 y 2015–25) y nueve operaciones (serie, máximo, mínimo, media, mediana, desviación estándar poblacional, rango, cambio absoluto, cambio porcentual). Se contrastan las observaciones, fuentes y resultados con un oráculo independiente. 4.131 tenían observaciones; 189 no tenían cobertura y 72 de las que sí tenían datos no permitían calcular la operación solicitada (p. ej. variación relativa con base no positiva o sólo una observación). No se imputan valores.

El test de contexto conserva el par de países aunque el contexto de la página sea China y EE. UU., cambia la métrica y aplica una media al período anterior. El test de comercio verifica registros, porcentajes y ausencias con 120 pares, tres flujos y tres años, además de la conversación exacta comunicada por el usuario. En 2025 ambos países disponen de 12 categorías de bienes por flujo; la suma publicada no es comparable directamente con el total WDI de bienes y servicios.

## Comportamiento nuevo

- Desglose de bienes por categoría, año común más reciente, selector de año/flujo/unidad, tabla, barras, histórico por categoría y CSV con fuente. Años sin todos los flujos/países señalados como parciales.
- Las preguntas de seguimiento se adaptan al resultado y a los países de la conversación. Se muestran sólo junto a la última respuesta.
- Los cálculos de medias, medianas, dispersión, rango, cambios y recuentos se ejecutan localmente, sin delegar los números al modelo.
- Las explicaciones de posibles factores económicos se distinguen de los hechos observados: una serie no demuestra causalidad y hace falta contrastar hipótesis con otros datos.

## Límites de la evaluación

No equivale a 5.760 peticiones independientes al modelo ni garantiza cobertura universal de lenguaje natural. Las combinaciones se generan a partir de plantillas de analista; son un control de regresión de las operaciones y del contexto. Las preguntas causales se contrastan con hipótesis generales, no con evidencia histórica causal externa. Las pruebas del Worker emplean mocks; la inferencia real y el despliegue necesitan validación posterior. No se estiman pronósticos, regresiones o correlaciones sin una operación verificable; el análisis conjunto de indicadores arbitrarios y el acceso web general quedan pendientes. No se ha aumentado la cuota ni se han añadido servicios de pago.

## Cobertura de todos los países y territorios

La prueba adicional recorre los 212 países y territorios: 56 tienen al menos un año con ambos flujos por categorías (1.322 registros país/año/flujo); 156 aún no tienen cobertura en esta instantánea. Macro AI admite todos sin listas cerradas, pero no inventa desgloses ausentes. El backfill diario de Comtrade reserva ahora hasta el 70% del presupuesto restante tras priorizar EE. UU. para los reporteros sin cobertura, manteniendo el cursor histórico y los límites existentes. La API puede no publicar datos para todos los territorios; no se garantiza una fecha de cobertura total.

Códigos ISO3 sin cobertura: AFG, ALB, DZA, ASM, ATG, ARM, ABW, AZE, BHS, BHR, BGD, BRB, BLR, BLZ, BEN, BMU, BTN, BOL, BIH, BWA, BRN, BFA, BDI, KHM, CMR, CPV, CYM, CAF, TCD, COM, CRI, CUB, CUW, DJI, DMA, DOM, COD, ECU, SLV, GNQ, ERI, SWZ, ETH, FRO, FJI, PYF, GAB, GMB, GEO, GHA, GRL, GRD, GUM, GTM, GIN, GNB, GUY, HTI, HND, HKG, ISL, IRN, IRQ, IMN, CIV, JAM, JOR, KAZ, KEN, KIR, KWT, KGZ, LAO, LBN, LSO, LBR, LBY, LIE, MAC, MDG, MWI, MDV, MLI, MHL, MRT, MUS, FSM, MDA, MCO, MNG, MNE, MAR, MOZ, MMR, NAM, NRU, NPL, NCL, NIC, NER, NGA, MKD, MNP, OMN, PAK, PLW, PSE, PAN, PNG, PRY, PRI, QAT, COG, RUS, RWA, KNA, LCA, MAF, VCT, WSM, SMR, STP, SAU, SEN, SRB, SYC, SLE, SXM, SLB, SOM, SSD, LKA, SDN, SUR, SYR, TJK, TZA, TLS, TGO, TON, TTO, TUN, TKM, TCA, TUV, UGA, UKR, VIR, URY, UZB, VUT, VEN, VNM, YEM, ZMB, ZWE.
