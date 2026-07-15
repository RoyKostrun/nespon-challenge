# Nespon Challenge — Account Level Manager

## Descripción

Solución al ejercicio técnico de Nespon Solutions. Consiste en un **Lightning Web Component (LWC)** que permite gestionar el nivel (`Level__c`) de las cuentas (Account) en Salesforce, mostrando los registros en dos tablas separadas (Level 1 y Level 2) con funcionalidades de filtrado, ordenamiento, paginación y actualización masiva de nivel, incluyendo validaciones de negocio del lado del servidor.

---

## Requisitos implementados

### Funcionalidad principal

- **Campo personalizado `Level__c`**: Picklist en el objeto Account con valores "Level 1" y "Level 2".
- **Lightning Page con dos tablas**: una para cuentas Level 1 y otra para Level 2.
- **Columnas en cada tabla**: Account Name, Phone Number, Last Modified By, y checkbox de selección (nativo del `lightning-datatable`).
- **Botón "Update Account Level"**: alterna el nivel de las cuentas seleccionadas (Level 1 ↔ Level 2) y refresca las tablas automáticamente.

### Filtrado y búsqueda

- Filtros de texto para **Name** y **Phone** en cada tabla (búsqueda parcial con `LIKE`).
- Filtro global de **Owner** (campo lookup con `lightning-record-picker` apuntando al objeto User) que aplica a ambas tablas simultáneamente.

### Ordenamiento y paginación

- Sorting por **Name** y **LastModifiedDate** (ascendente y descendente) mediante clic en los encabezados de columna.
- Paginación server-side con `LIMIT`/`OFFSET`, botones "Anterior"/"Siguiente" e indicador de página actual ("Página X de Y").

### Reglas de negocio (validaciones server-side)

- **Bloqueo por Opportunity Closed Won**: no se permite cambiar el nivel si la cuenta tiene al menos una Opportunity con `StageName = 'Closed Won'`.
- **Bloqueo de downgrade para Customer - Direct**: no se permite bajar de Level 2 a Level 1 si el campo `Type` de la cuenta es `'Customer - Direct'`.
- **Éxito parcial**: se procesan los registros válidos y se devuelven mensajes claros para los que fallan validación, utilizando `Database.update(list, false)`.

### Accesibilidad y experiencia de usuario

- **Toast notifications**: mensajes de éxito (verde), advertencia (amarillo) y error (rojo) usando `ShowToastEvent`.
- **Modal de confirmación**: diálogo previo a la ejecución de la actualización que indica cuántas cuentas serán modificadas.
- **Spinner de carga**: indicador visual (`lightning-spinner`) mientras se ejecutan las llamadas al servidor.
- **Botón deshabilitado**: el botón "Update Account Level" se deshabilita cuando no hay cuentas seleccionadas.

### Tests

- Clase de test `AccountLevelControllerTest` con 6 métodos que cubren: consulta básica, consulta con filtros, actualización exitosa, bloqueo por Closed Won, bloqueo por Customer - Direct, y lista vacía de IDs.

---

## Estructura del proyecto

```
force-app/main/default/
├── classes/
│   ├── AccountLevelController.cls            # Controlador Apex (queries + lógica de negocio)
│   ├── AccountLevelController.cls-meta.xml
│   ├── AccountLevelControllerTest.cls         # Clase de test
│   └── AccountLevelControllerTest.cls-meta.xml
└── lwc/
    └── accountLevelManager/
        ├── accountLevelManager.html           # Template del componente
        ├── accountLevelManager.js             # Lógica del componente
        ├── accountLevelManager.js-meta.xml    # Configuración y targets
        └── accountLevelManager.css            # Estilos
```

---

## Cómo conectar una Developer Org

1. Crear una Developer Edition en [https://developer.salesforce.com/signup](https://developer.salesforce.com/signup).
2. Instalar la [Salesforce CLI](https://developer.salesforce.com/tools/salesforcecli).
3. Instalar [VS Code](https://code.visualstudio.com/) con la extensión **Salesforce Extension Pack**.
4. Desde la terminal, dentro del directorio del proyecto, autorizar la org:

```bash
sf org login web --alias mi-org --set-default
```

5. Se abrirá el navegador para iniciar sesión. Hacer clic en "Permitir" cuando solicite autorización.
6. Verificar la conexión:

```bash
sf org display
```

---

## Cómo desplegar el proyecto

### Prerequisito: crear el campo Level__c manualmente

Antes de desplegar el código, crear el campo en la org:

1. Setup → Object Manager → **Account** → Fields & Relationships → **New**.
2. Tipo: **Picklist**.
3. Field Label: `Level` (el API name queda `Level__c` automáticamente).
4. Valores (uno por línea):
   ```
   Level 1
   Level 2
   ```
5. Marcar "Restringir la lista de selección a los valores definidos en el conjunto de valores".
6. Siguiente → dejar visibilidad por defecto → Siguiente → agregar a todos los layouts → **Guardar**.

### Desplegar las clases Apex y el componente LWC

```bash
sf project deploy start --source-dir force-app/main/default/classes --source-dir force-app/main/default/lwc/accountLevelManager
```

Verificar que la salida diga `Status: Succeeded`.

---

## Cómo asignar los permisos

El campo `Level__c` se configura como visible para todos los perfiles durante su creación (paso 3 de "Establecer seguridad de nivel de campo"). Si es necesario ajustar permisos posteriormente:

1. Setup → Object Manager → Account → Fields & Relationships → **Level** → "Establecer seguridad de nivel de campo".
2. Marcar **Visible** para los perfiles que necesiten acceso (mínimamente "System Administrator" / "Administrador del sistema").

Las clases Apex se despliegan con `with sharing`, por lo que respetan las reglas de compartición de la org.

---

## Cómo ejecutar los tests

Desde la terminal:

```bash
sf apex run test --tests AccountLevelControllerTest --result-format human --wait 5
```

Esto ejecuta los 6 métodos de test y muestra los resultados. Todos deberían pasar con status `Pass`.

Para ver el porcentaje de cobertura de código:

```bash
sf apex run test --tests AccountLevelControllerTest --code-coverage --result-format human --wait 5
```

---

## Cómo crear datos de ejemplo

Para probar todas las funcionalidades, crear los siguientes registros:

### Cuentas (Account)

| Nombre de la cuenta | Teléfono  | Level   | Type              |
|---------------------|-----------|---------|-------------------|
| Cliente Uno         | 111-1111  | Level 1 | (vacío)           |
| Cliente Dos         | 222-2222  | Level 1 | (vacío)           |
| Cliente Tres        | 333-3333  | Level 2 | Customer - Direct |
| Cliente Cuatro      | 444-4444  | Level 2 | (vacío)           |
| Cliente Bloqueada   | 555-5555  | Level 1 | (vacío)           |

### Oportunidad (Opportunity)

| Nombre              | Cuenta asociada   | Etapa      | Fecha de cierre |
|---------------------|-------------------|------------|-----------------|
| Oportunidad Cerrada | Cliente Bloqueada  | Closed Won | (fecha actual)  |

### Pruebas esperadas

- **Actualización exitosa**: seleccionar "Cliente Uno" → Update Account Level → debe moverse de Level 1 a Level 2.
- **Bloqueo por Closed Won**: seleccionar "Cliente Bloqueada" → Update Account Level → toast de warning indicando que tiene una Opportunity en Closed Won.
- **Bloqueo por Customer - Direct**: seleccionar "Cliente Tres" en Level 2 → Update Account Level → toast de warning indicando que no se puede hacer downgrade.
- **Éxito parcial**: seleccionar "Cliente Uno" + "Cliente Bloqueada" simultáneamente → debe actualizar "Cliente Uno" y mostrar warning para "Cliente Bloqueada".

---

## Cómo agregar el componente a una Lightning Page

1. Setup → buscar **"Generador de aplicaciones Lightning"** (Lightning App Builder).
2. Clic en **Nuevo** → seleccionar **Página de aplicación** → Siguiente.
3. Etiqueta: `Account Level Manager` → Siguiente.
4. Elegir layout **"Una región"** → Listo.
5. En el panel izquierdo, buscar el componente **`accountLevelManager`** (sección "Personalizado").
6. Arrastrar el componente al área central de la página.
7. Clic en **Guardar** → **Activar** → "Activar para todos los usuarios" → **Guardar**.
8. Para acceder a la página: App Launcher (9 puntitos) → buscar **"Account Level Manager"**.

---

## Decisiones técnicas y supuestos

### Arquitectura

- **Queries dinámicas en Apex**: se optó por queries dinámicas (SOQL dinámico) para poder construir cláusulas `WHERE` flexibles según los filtros aplicados (nombre, teléfono, owner), en vez de múltiples métodos con queries estáticas. Se utiliza `String.escapeSingleQuotes()` para prevenir inyección SOQL.

- **Paginación server-side**: se implementó con `LIMIT` / `OFFSET` en vez de traer todos los registros al cliente y paginar en JavaScript. Esto escala mejor con grandes volúmenes de datos.

- **Llamadas imperativas en vez de `@wire`**: el componente usa llamadas imperativas a Apex (`async/await`) en vez del decorador `@wire`. Esto permite mayor control sobre cuándo se ejecutan las consultas (al cambiar filtros, al paginar, al actualizar niveles), dado que `@wire` con `cacheable=true` puede devolver datos cacheados luego de un `update`.

- **`Database.update(list, false)` para éxito parcial**: el segundo parámetro `false` indica `allOrNone = false`, lo que permite que los registros válidos se actualicen incluso si otros fallan. Los errores de DML se mapean de vuelta al resultado por registro.

- **Subquery de Opportunities**: para validar la regla de Closed Won, se usa una subquery `(SELECT Id FROM Opportunities WHERE StageName = 'Closed Won' LIMIT 1)` directamente en la consulta de accounts, evitando una segunda query separada.

### Supuestos

- Se asume que el campo `Level__c` se crea manualmente en la org antes de desplegar el código (no se incluye en el deploy para evitar conflictos si el campo ya existe).
- Se asume un solo tipo de registro (Record Type) para Account; no se implementó lógica diferenciada por Record Type.
- El filtro de Owner busca usuarios del objeto `User` estándar de Salesforce.
- El tamaño de página por defecto es 10 registros. Puede modificarse cambiando la constante `PAGE_SIZE` en `accountLevelManager.js`.

---

## Limitaciones conocidas

- **Debounce en filtros de texto**: los filtros de Nombre y Teléfono disparan una consulta al servidor en cada pulsación de tecla (`onchange`). En un entorno con muchos registros, esto podría generar un número elevado de llamadas. Una mejora sería implementar un debounce de 300-500ms para agrupar las pulsaciones antes de lanzar la consulta.

- **Sorting limitado a Name**: aunque el backend soporta sorting por `Name` y `LastModifiedDate`, en la definición de columnas del datatable solo la columna "Account Name" tiene `sortable: true`. Para habilitar sorting en "Last Modified By" habría que agregar una columna explícita de `LastModifiedDate` con `sortable: true` (actualmente se muestra `LastModifiedBy.Name`, que es un campo de relación y no se puede ordenar directamente en el datatable).

- **Cache de `@AuraEnabled(cacheable=true)`**: el método `getAccounts` está marcado como cacheable para mejorar el rendimiento. Sin embargo, después de una actualización de nivel, los datos cacheados pueden tardar un instante en invalidarse. Esto se mitiga con las llamadas imperativas que fuerzan la recarga.

- **Paginación con `OFFSET`**: SOQL tiene un límite de `OFFSET` de 2000 registros. Para datasets con más de 2000 registros por nivel, habría que implementar cursor-based pagination.

---

## Tecnologías utilizadas

- **Lightning Web Components (LWC)** — framework de frontend de Salesforce
- **Apex** — lenguaje de backend de Salesforce
- **SOQL** — lenguaje de consulta de Salesforce
- **SLDS** — Salesforce Lightning Design System (clases CSS)
- **Salesforce CLI (sf)** — herramienta de línea de comandos para deploy
- **VS Code** con Salesforce Extension Pack — IDE de desarrollo

---

## Autor

Roy Kostrun

---

## Licencia

Este proyecto fue creado como parte de una prueba técnica para Nespon Solutions.