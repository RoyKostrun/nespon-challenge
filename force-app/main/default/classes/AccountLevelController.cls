// Controlador Apex para la gestión de niveles de Account (Level__c).
// Expone dos métodos @AuraEnabled consumidos por el LWC accountLevelManager:
//     - getAccounts: consulta paginada, filtrada y ordenada de cuentas por nivel
//     - updateAccountLevels: actualización masiva de nivel con validaciones de negocio  
public with sharing class AccountLevelController {

    // estructuras de datos para comunicación LWC / Apex
    // Wrapper que encapsula el resultado de una consulta de cuentas, contiene la lista de registros de la página actual y el total de registros que coinciden con los filtros (para calcular páginas)
    
    public class AccountsResult {
        @AuraEnabled public List<Account> records;
        @AuraEnabled public Integer totalRecords;
    }

    // Wrapper que encapsula el resultado de la actualización de una cuenta individual, permite devolver un resultado por cada registro procesado (éxito parcial)
    public class UpdateResult {
        @AuraEnabled public Id accountId; // Id de la cuenta procesada

        @AuraEnabled public Boolean success;
        @AuraEnabled public String message;
    }
    

    //  Campos permitidos para ORDER BY. Se valida contra este set para prevenir inyección SOQL en el campo de ordenamiento.
    private static final Set<String> ALLOWED_SORT_FIELDS = new Set<String>{ 'Name', 'LastModifiedDate' };

    // Consulta cuentas de un nivel determinado con soporte para filtrados, ordenamiento y paginacion
    @AuraEnabled(cacheable=true)
    public static AccountsResult getAccounts(
        String level,
        String nameFilter,
        String phoneFilter,
        Id ownerId,
        String sortField,
        String sortDirection,
        Integer pageSize,
        Integer pageNumber
    ) {
        // Limpieza y validación del campo de ordenamiento
        // Si el campo no está en la lista de permitidos, se usa 'Name' por defecto para prevenir inyección SOQL
        if (String.isBlank(sortField) || !ALLOWED_SORT_FIELDS.contains(sortField)) {
            sortField = 'Name';
        }

        // Dirección de orden: solo se permite ASC o DESC, default ASC
        String dir = (sortDirection != null && sortDirection.toUpperCase() == 'DESC') ? 'DESC' : 'ASC';

        // Limpieza y validación de parámetros de paginación 
        Integer pgSize = (pageSize == null || pageSize <= 0) ? 10 : pageSize;
        Integer pgNumber = (pageNumber == null || pageNumber <= 0) ? 1 : pageNumber;
        Integer offsetVal = (pgNumber - 1) * pgSize;

        // Construcción dinámica de la cláusula WHERE
        // Se usa SOQL dinámico para poder agregar condiciones opcionales según los filtros
        List<String> conditions = new List<String>();
        conditions.add('Level__c = :level');

        if (String.isNotBlank(nameFilter)) {
            conditions.add('Name LIKE \'%' + String.escapeSingleQuotes(nameFilter) + '%\'');
        }
        if (String.isNotBlank(phoneFilter)) {
            conditions.add('Phone LIKE \'%' + String.escapeSingleQuotes(phoneFilter) + '%\'');
        }
        if (ownerId != null) {
            conditions.add('OwnerId = \'' + String.escapeSingleQuotes(String.valueOf(ownerId)) + '\'');
        }
        // Unir todas las condiciones con AND
        String whereClause = String.join(conditions, ' AND ');

        // Query principal: registros de la página actual 
        String query =
            'SELECT Id, Name, Phone, Type, OwnerId, LastModifiedBy.Name, LastModifiedDate ' +
            'FROM Account WHERE ' + whereClause +
            ' ORDER BY ' + sortField + ' ' + dir +
            ' LIMIT :pgSize OFFSET :offsetVal';
        
        //  Query de conteo: total de registros que cumplen los filtros
        String countQuery = 'SELECT COUNT() FROM Account WHERE ' + whereClause;

        AccountsResult result = new AccountsResult();
        result.records = Database.query(query);
        result.totalRecords = Database.countQuery(countQuery);
        return result;
    }
    
    //Alterna el nivel de las cuentas indicadas (Level 1 ↔ Level 2),
    //aplicando las siguientes reglas de negocio:
     //         1. NO se permite el cambio si la cuenta tiene al menos una
     //            Opportunity con StageName = 'Closed Won'.
     //         2. NO se permite el downgrade (Level 2 → Level 1) si el campo
     //            Type de la cuenta es 'Customer - Direct'.
    @AuraEnabled
    public static List<UpdateResult> updateAccountLevels(List<Id> accountIds) {
        List<UpdateResult> results = new List<UpdateResult>();
        // Validación de entrada
        if (accountIds == null || accountIds.isEmpty()) {
            return results;
        }
        //Consulta de cuentas con subquery de Opportunities 
        Map<Id, Account> accountsMap = new Map<Id, Account>([
            SELECT Id, Name, Level__c, Type,
                (SELECT Id FROM Opportunities WHERE StageName = 'Closed Won' LIMIT 1)
            FROM Account
            WHERE Id IN :accountIds
        ]);

        List<Account> toUpdate = new List<Account>();

        // Iteración y validación registro por registro
        for (Id accId : accountIds) {
            Account acc = accountsMap.get(accId);
            UpdateResult r = new UpdateResult();
            r.accountId = accId;

            // Validación: la cuenta existe y es accesible para el usuario actual
            if (acc == null) {
                r.success = false;
                r.message = 'Account not found or not accessible.';
                results.add(r);
                continue;
            }
            
            // Regla 1: Bloquear si tiene Opportunities en Closed Won
            if (!acc.Opportunities.isEmpty()) {
                r.success = false;
                r.message = 'No se puede cambiar el nivel: la cuenta tiene una oportunidad Closed Won.';
                results.add(r);
                continue;
            }

            // Determinar el nuevo nivel (alternancia: Level 1 ↔ Level 2)
            String currentLevel = acc.Level__c;
            String newLevel = (currentLevel == 'Level 1') ? 'Level 2' : 'Level 1';

            // Regla 2: Bloquear downgrade si Type = 'Customer - Direct'
            if (currentLevel == 'Level 2' && newLevel == 'Level 1' && acc.Type == 'Customer - Direct') {
                r.success = false;
                r.message = 'No se puede bajar de Level 2 a Level 1 para cuentas tipo "Customer - Direct".';
                results.add(r);
                continue;
            }

            toUpdate.add(new Account(Id = acc.Id, Level__c = newLevel));
            r.success = true;
            r.message = 'Actualizado a ' + newLevel + '.';
            results.add(r);
        }

        // Ejecución del DML con éxito parcial
        if (!toUpdate.isEmpty()) {
            List<Database.SaveResult> saveResults = Database.update(toUpdate, false);
            Map<Id, Database.SaveResult> saveResultMap = new Map<Id, Database.SaveResult>();
            for (Integer i = 0; i < toUpdate.size(); i++) {
                saveResultMap.put(toUpdate[i].Id, saveResults[i]);
            }
            for (UpdateResult r : results) {
                if (saveResultMap.containsKey(r.accountId)) {
                    Database.SaveResult sr = saveResultMap.get(r.accountId);
                    if (!sr.isSuccess() && !sr.getErrors().isEmpty()) {
                        r.success = false;
                        r.message = sr.getErrors()[0].getMessage();
                    }
                }
            }
        }

        return results;
    }
}