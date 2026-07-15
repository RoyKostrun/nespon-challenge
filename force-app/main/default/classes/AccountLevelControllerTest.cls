/**
 * @description Clase de test para AccountLevelController.
 *              Cubre los siguientes escenarios:
 *              - Consulta básica de cuentas por nivel
 *              - Consulta con filtros de nombre y teléfono
 *              - Actualización exitosa de nivel
 *              - Bloqueo por Opportunity en Closed Won (Regla 1)
 *              - Bloqueo de downgrade para Customer - Direct (Regla 2)
 *              - Manejo de lista vacía de IDs
 *
 * @author      Roy Kostrun
 * @date        2026-07-14
 * @see         AccountLevelController
 */
@isTest
private class AccountLevelControllerTest {

    /**
     * @description Configuración de datos de prueba compartidos por todos los tests.
     *              Crea 3 cuentas y 1 oportunidad:
     *              - acc1: Level 1, sin restricciones (candidata para actualización exitosa)
     *              - acc2: Level 2, Type 'Customer - Direct' (debe bloquearse el downgrade)
     *              - acc3: Level 1, con Opportunity Closed Won (debe bloquearse el cambio)
     */
    @testSetup
    static void setup() {
        // Cuenta sin restricciones - Level 1
        Account acc1 = new Account(Name = 'Test Acc 1', Level__c = 'Level 1', Phone = '123456');

        // Cuenta tipo Customer - Direct - Level 2 (para probar regla de downgrade)
        Account acc2 = new Account(Name = 'Test Acc 2', Level__c = 'Level 2', Type = 'Customer - Direct', Phone = '654321');

        // Cuenta con Opportunity Closed Won - Level 1 (para probar regla de bloqueo)
        Account acc3 = new Account(Name = 'Test Acc 3', Level__c = 'Level 1', Phone = '111222');

        insert new List<Account>{ acc1, acc2, acc3 };

        // Crear Opportunity en Closed Won asociada a acc3
        Opportunity opp = new Opportunity(
            Name = 'Closed Opp',
            AccountId = acc3.Id,
            StageName = 'Closed Won',
            CloseDate = Date.today()
        );
        insert opp;
    }

    /**
     * @description Verifica que getAccounts devuelve correctamente las cuentas
     *              filtradas por nivel. Debe encontrar 2 cuentas en Level 1
     *              (acc1 y acc3, creadas en @testSetup).
     */
    @isTest
    static void testGetAccounts() {
        Test.startTest();
        AccountLevelController.AccountsResult result = AccountLevelController.getAccounts(
            'Level 1',      // level
            null,           // nameFilter (sin filtro)
            null,           // phoneFilter (sin filtro)
            null,           // ownerId (sin filtro)
            'Name',         // sortField
            'ASC',          // sortDirection
            10,             // pageSize
            1               // pageNumber
        );
        Test.stopTest();

        System.assertEquals(2, result.totalRecords, 'Debe haber 2 cuentas Level 1');
    }

    /**
     * @description Verifica que los filtros de nombre y teléfono funcionan
     *              correctamente, devolviendo solo los registros que coinciden
     *              con ambos criterios simultáneamente.
     */
    @isTest
    static void testGetAccountsWithFilters() {
        Test.startTest();
        AccountLevelController.AccountsResult result = AccountLevelController.getAccounts(
            'Level 1',          // level
            'Acc 1',            // nameFilter (coincide con 'Test Acc 1')
            '123456',           // phoneFilter (coincide con acc1)
            null,               // ownerId
            'LastModifiedDate', // sortField
            'DESC',             // sortDirection
            5,                  // pageSize
            1                   // pageNumber
        );
        Test.stopTest();

        System.assertEquals(1, result.totalRecords, 'El filtro debe devolver solo 1 cuenta');
    }

    /**
     * @description Verifica que una cuenta sin restricciones puede cambiar
     *              de nivel exitosamente (Level 1 → Level 2).
     */
    @isTest
    static void testUpdateAccountLevels_success() {
        Account acc = [SELECT Id FROM Account WHERE Name = 'Test Acc 1'];

        Test.startTest();
        List<AccountLevelController.UpdateResult> results = AccountLevelController.updateAccountLevels(
            new List<Id>{ acc.Id }
        );
        Test.stopTest();

        System.assertEquals(1, results.size());
        System.assertEquals(true, results[0].success, 'La actualización debería ser exitosa');

        // Verificar que el nivel cambió en la base de datos
        Account updated = [SELECT Level__c FROM Account WHERE Id = :acc.Id];
        System.assertEquals('Level 2', updated.Level__c, 'El nivel debería haber cambiado a Level 2');
    }

    /**
     * @description Verifica que la REGLA 1 funciona: no se permite cambiar el nivel
     *              si la cuenta tiene una Opportunity en StageName = 'Closed Won'.
     */
    @isTest
    static void testUpdateAccountLevels_closedWonBlock() {
        Account acc = [SELECT Id FROM Account WHERE Name = 'Test Acc 3'];

        Test.startTest();
        List<AccountLevelController.UpdateResult> results = AccountLevelController.updateAccountLevels(
            new List<Id>{ acc.Id }
        );
        Test.stopTest();

        System.assertEquals(false, results[0].success, 'Debe bloquear por Closed Won');
        System.assert(
            results[0].message.contains('Closed Won'),
            'El mensaje debe mencionar Closed Won'
        );
    }

    /**
     * @description Verifica que la REGLA 2 funciona: no se permite el downgrade
     *              de Level 2 → Level 1 si Type = 'Customer - Direct'.
     */
    @isTest
    static void testUpdateAccountLevels_directCustomerBlock() {
        Account acc = [SELECT Id FROM Account WHERE Name = 'Test Acc 2'];

        Test.startTest();
        List<AccountLevelController.UpdateResult> results = AccountLevelController.updateAccountLevels(
            new List<Id>{ acc.Id }
        );
        Test.stopTest();

        System.assertEquals(false, results[0].success, 'Debe bloquear downgrade de Customer - Direct');
        System.assert(
            results[0].message.contains('Customer - Direct'),
            'El mensaje debe mencionar Customer - Direct'
        );
    }

    //Verifica que el método maneja correctamente una lista vacía
    //de IDs, devolviendo una lista vacía de resultados sin errores.
    
    @isTest
    static void testUpdateAccountLevels_emptyList() {
        Test.startTest();
        List<AccountLevelController.UpdateResult> results = AccountLevelController.updateAccountLevels(new List<Id>());
        Test.stopTest();

        System.assertEquals(0, results.size(), 'Lista vacía debe devolver 0 resultados');
    }
}