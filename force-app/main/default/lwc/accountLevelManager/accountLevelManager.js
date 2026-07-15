
// Componente LWC "Account Level Manager".
 //              Muestra cuentas de Salesforce en dos tablas separadas por nivel (Level 1 y Level 2),
 //              con funcionalidades de filtrado, ordenamiento, paginación y actualización masiva.
 //
 //              Flujo principal:
 //              1. Al cargar (connectedCallback), consulta las cuentas de cada nivel vía Apex.
 //              2. El usuario puede filtrar por nombre, teléfono u owner.
 //              3. El usuario selecciona cuentas con los checkboxes del datatable.
 //              4. Al hacer clic en "Update Account Level", se abre un modal de confirmación.
 //              5. Al confirmar, se llama a Apex para alternar los niveles.
 //              6. Se muestran toast notifications con el resultado y se recargan las tablas.

import { LightningElement } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getAccounts from '@salesforce/apex/AccountLevelController.getAccounts';
import updateAccountLevels from '@salesforce/apex/AccountLevelController.updateAccountLevels';


// Definición de columnas para ambos datatables.
 //              - Account Name: texto, sortable (permite ordenar al hacer clic en el header)
 //              - Phone Number: tipo phone (Salesforce le da formato de teléfono)
 //              - Last Modified By: campo aplanado (flatten) desde LastModifiedBy.Name
 //
 //              El checkbox de selección es nativo del lightning-datatable y no necesita
 //              definirse como columna; se activa automáticamente con el atributo onrowselection.
 
const COLUMNS = [
    { label: 'Account Name', fieldName: 'Name', type: 'text', sortable: true },
    { label: 'Phone Number', fieldName: 'Phone', type: 'phone' },
    { label: 'Last Modified By', fieldName: 'LastModifiedByName', type: 'text' }
];

//  Cantidad de registros por página. 
const PAGE_SIZE = 2;

export default class AccountLevelManager extends LightningElement {

    // Propiedades Compartidas
   

    // Columnas del datatable (compartidas entre ambas tablas) 
    columns = COLUMNS;

    // Tamaño de página para la paginación 
    pageSize = PAGE_SIZE;

    // Flag de carga: muestra/oculta el spinner global 
    isLoading = false;

    // Flag del modal: controla la visibilidad del diálogo de confirmación 
    showModal = false;

    // Id del Owner seleccionado en el filtro global (null = sin filtro)
    ownerId;

    // Estado de la tabla Level 1
    // Cada tabla mantiene su propio estado independiente de filtros, orden,
    // paginación y selección, permitiendo operar una sin afectar la otra.

    // Registros actuales mostrados en la tabla Level 1 
    level1Records = [];
    // Total de registros Level 1 (para calcular páginas) */
    level1TotalRecords = 0;
    // Página actual de Level 1 */
    level1PageNumber = 1;
    // Campo de ordenamiento actual de Level 1 
    level1SortField = 'Name';
    // Dirección de ordenamiento actual de Level 1 
    level1SortDirection = 'asc';
    // Texto del filtro de nombre de Level 1 
    level1NameFilter = '';
    // Texto del filtro de teléfono de Level 1 
    level1PhoneFilter = '';
    // IDs de las filas seleccionadas en Level 1 
    selectedLevel1Ids = [];

    // Estado de la cuenta Level 2 

    level2Records = [];
    level2TotalRecords = 0;
    level2PageNumber = 1;
    level2SortField = 'Name';
    level2SortDirection = 'asc';
    level2NameFilter = '';
    level2PhoneFilter = '';
    selectedLevel2Ids = [];

    // lifecycle hook

    // Se ejecuta cuando el componente se inserta en el DOM.
    //            Carga los datos iniciales de ambas tablas.
    
    connectedCallback() {
        this.loadLevel1();
        this.loadLevel2();
    }

    // Carga de datos (llamadas imperativas a Apex)

    // Carga los registros de Level 1 desde Apex.
     //              Envía todos los parámetros de filtro, orden y paginación actuales.
     //              Se usa llamada imperativa (en vez de @wire) para tener control
     //              sobre cuándo se ejecuta la recarga (después de filtrar, paginar, o actualizar).
    
    async loadLevel1() {
        this.isLoading = true;
        try {
            const result = await getAccounts({
                level: 'Level 1',
                nameFilter: this.level1NameFilter,
                phoneFilter: this.level1PhoneFilter,
                ownerId: this.ownerId,
                sortField: this.level1SortField,
                sortDirection: this.level1SortDirection,
                pageSize: this.pageSize,
                pageNumber: this.level1PageNumber
            });
            // Aplanar los registros para que LastModifiedBy.Name sea accesible como campo directo
            this.level1Records = this.flatten(result.records);
            this.level1TotalRecords = result.totalRecords;
        } catch (error) {
            this.showToast('Error', this.getErrorMessage(error), 'error');
        } finally {
            this.isLoading = false;
        }
    }

    // Carga los registros de Level 2 desde Apex.
     //              Misma lógica que loadLevel1 pero con estado independiente.
     
    async loadLevel2() {
        this.isLoading = true;
        try {
            const result = await getAccounts({
                level: 'Level 2',
                nameFilter: this.level2NameFilter,
                phoneFilter: this.level2PhoneFilter,
                ownerId: this.ownerId,
                sortField: this.level2SortField,
                sortDirection: this.level2SortDirection,
                pageSize: this.pageSize,
                pageNumber: this.level2PageNumber
            });
            this.level2Records = this.flatten(result.records);
            this.level2TotalRecords = result.totalRecords;
        } catch (error) {
            this.showToast('Error', this.getErrorMessage(error), 'error');
        } finally {
            this.isLoading = false;
        }
    }

    // Utilidades

    //               Aplana los registros de Account para que los campos de relación
     //              sean accesibles directamente por el datatable.
     //              El datatable no puede acceder a campos anidados como
     //              "LastModifiedBy.Name", así que lo copiamos a un campo
     //              de primer nivel llamado "LastModifiedByName".
     //
     //  {Array} records - Lista de registros Account desde Apex
     //  {Array} Registros con el campo LastModifiedByName agregado
     
    flatten(records) {
        return (records || []).map((rec) => ({
            ...rec,
            LastModifiedByName: rec.LastModifiedBy ? rec.LastModifiedBy.Name : ''
        }));
    }

    //              Extrae el mensaje de error de una respuesta de error de Apex.
     //              Los errores de @AuraEnabled vienen en error.body.message.
     //
     //  {Object} error - Objeto de error capturado en el catch
     //  {String} Mensaje de error legible
    
    getErrorMessage(error) {
        return error && error.body && error.body.message ? error.body.message : 'Error desconocido.';
    }

    //  Muestra una notificación toast al usuario.
     //              Usa el evento estándar ShowToastEvent de Lightning.
    
     // {String} title   - Título del toast (ej: 'Éxito', 'Error')
     // {String} message - Mensaje descriptivo
     // {String} variant - Tipo visual: 'success', 'error', 'warning', 'info'
     
    showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }

    // Handlers: Filtro global de owners

    //              Maneja el cambio en el filtro de Owner.
    //              Actualiza el ownerId y recarga ambas tablas desde la página 1,
    //              ya que el filtro aplica globalmente a ambas.
    
    // {Event} event - Evento del lightning-record-picker (detail.recordId)
     
    handleOwnerChange(event) {
        this.ownerId = event.detail.recordId;
        this.level1PageNumber = 1;  // Resetear a página 1 al cambiar filtro
        this.level2PageNumber = 1;
        this.loadLevel1();
        this.loadLevel2();
    }

    // Handlers: Tabla Level 1 (filtros, orden, paginación, selección)

    //              Maneja el cambio en el filtro de nombre de Level 1.
    //              Resetea la paginación a la página 1 y recarga.
     
    handleLevel1NameFilter(event) {
        this.level1NameFilter = event.target.value;
        this.level1PageNumber = 1;
        this.loadLevel1();
    }

    //  Maneja el cambio en el filtro de teléfono de Level 1. 
    handleLevel1PhoneFilter(event) {
        this.level1PhoneFilter = event.target.value;
        this.level1PageNumber = 1;
        this.loadLevel1();
    }

    //              Maneja el evento de ordenamiento del datatable Level 1.
    //              El datatable emite el campo y la dirección en event.detail.
     
    handleLevel1Sort(event) {
        this.level1SortField = event.detail.fieldName;
        this.level1SortDirection = event.detail.sortDirection;
        this.loadLevel1();
    }

    //              Captura las filas seleccionadas (checkboxes) del datatable Level 1.
    //             Almacena los IDs para usarlos en la actualización masiva.
     
    handleLevel1Selection(event) {
        this.selectedLevel1Ids = event.detail.selectedRows.map((row) => row.Id);
    }

    // Navega a la página anterior en Level 1 (si existe). 
    handleLevel1Prev() {
        if (this.level1PageNumber > 1) {
            this.level1PageNumber -= 1;
            this.loadLevel1();
        }
    }

    // Navega a la página siguiente en Level 1 (si existe). 
    handleLevel1Next() {
        if (this.level1PageNumber < this.level1TotalPages) {
            this.level1PageNumber += 1;
            this.loadLevel1();
        }
    }

    // Handlers: Tabla Level 2 

    handleLevel2NameFilter(event) {
        this.level2NameFilter = event.target.value;
        this.level2PageNumber = 1;
        this.loadLevel2();
    }

    handleLevel2PhoneFilter(event) {
        this.level2PhoneFilter = event.target.value;
        this.level2PageNumber = 1;
        this.loadLevel2();
    }

    handleLevel2Sort(event) {
        this.level2SortField = event.detail.fieldName;
        this.level2SortDirection = event.detail.sortDirection;
        this.loadLevel2();
    }

    handleLevel2Selection(event) {
        this.selectedLevel2Ids = event.detail.selectedRows.map((row) => row.Id);
    }

    handleLevel2Prev() {
        if (this.level2PageNumber > 1) {
            this.level2PageNumber -= 1;
            this.loadLevel2();
        }
    }

    handleLevel2Next() {
        if (this.level2PageNumber < this.level2TotalPages) {
            this.level2PageNumber += 1;
            this.loadLevel2();
        }
    }

    // Getters (propiedades calculadas para el template)

    //Calcula el total de páginas para Level 1 
    get level1TotalPages() {
        return Math.max(1, Math.ceil(this.level1TotalRecords / this.pageSize));
    }

    /// Calcula el total de páginas para Level 2 
    get level2TotalPages() {
        return Math.max(1, Math.ceil(this.level2TotalRecords / this.pageSize));
    }

    // Deshabilita el botón "Anterior" de Level 1 si estamos en la primera página 
    get level1PrevDisabled() {
        return this.level1PageNumber <= 1;
    }

    // Deshabilita el botón "Siguiente" de Level 1 si estamos en la última página 
    get level1NextDisabled() {
        return this.level1PageNumber >= this.level1TotalPages;
    }

    // Deshabilita el botón "Anterior" de Level 2 
    get level2PrevDisabled() {
        return this.level2PageNumber <= 1;
    }

    // Deshabilita el botón "Siguiente" de Level 2 
    get level2NextDisabled() {
        return this.level2PageNumber >= this.level2TotalPages;
    }

    //              Cuenta total de filas seleccionadas entre ambas tablas.
    //              Se usa para mostrar en el modal y para deshabilitar el botón.
     
    get selectedCount() {
        return this.selectedLevel1Ids.length + this.selectedLevel2Ids.length;
    }

    // Deshabilita el botón "Update Account Level" si no hay selección 
    get updateDisabled() {
        return this.selectedCount === 0;
    }

    // Handlers: Actualización del nivel (botón + modal + llamada Apex)

    //              Abre el modal de confirmación al hacer clic en "Update Account Level".
    //              No hace nada si no hay cuentas seleccionadas (el botón debería
    //              estar deshabilitado, pero se verifica como medida defensiva).

    handleUpdateClick() {
        if (this.selectedCount === 0) {
            return;
        }
        this.showModal = true;
    }

    // Cierra el modal sin ejecutar ninguna acción. 
    handleCancelModal() {
        this.showModal = false;
    }

    //              Ejecuta la actualización masiva de nivel tras la confirmación del modal.
    //              Flujo:
    //              1. Cierra el modal
    //              2. Activa el spinner de carga
    //              3. Combina los IDs seleccionados de ambas tablas
    //              4. Llama a updateAccountLevels en Apex
    //              5. Procesa los resultados separando éxitos y fallos
    //              6. Muestra toast(s) con el resultado
    //              7. Limpia las selecciones y recarga ambas tablas
    //              8. Desactiva el spinner
    
    async handleConfirmUpdate() {
        this.showModal = false;
        this.isLoading = true;

        // Combinar IDs seleccionados de ambas tablas en un solo array
        const allIds = [...this.selectedLevel1Ids, ...this.selectedLevel2Ids];

        try {
            // Llamada al método Apex que procesa la actualización
            const results = await updateAccountLevels({ accountIds: allIds });

            // Separar resultados exitosos de fallidos
            const failures = results.filter((r) => !r.success);
            const successes = results.filter((r) => r.success);

            // Toast de éxito si al menos un registro se actualizó
            if (successes.length > 0) {
                this.showToast('Éxito', `${successes.length} cuenta(s) actualizada(s) correctamente.`, 'success');
            }

            // Toast de advertencia con los mensajes de error de los registros que fallaron
            if (failures.length > 0) {
                const messages = failures.map((f) => f.message).join(' | ');
                this.showToast('Algunas actualizaciones fallaron', messages, 'warning');
            }

            // Limpiar selecciones y recargar ambas tablas para reflejar los cambios
            this.selectedLevel1Ids = [];
            this.selectedLevel2Ids = [];
            await this.loadLevel1();
            await this.loadLevel2();
        } catch (error) {
            // Error inesperado (problemas de red, permisos, etc.)
            this.showToast('Error', this.getErrorMessage(error), 'error');
        } finally {
            this.isLoading = false;
        }
    }
}