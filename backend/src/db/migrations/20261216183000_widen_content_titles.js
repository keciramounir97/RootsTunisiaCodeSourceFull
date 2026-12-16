async function widenContentTitles(knex) {
    const tables = ['family_trees', 'books', 'gallery', 'audios', 'documents', 'articles', 'notes', 'tasks', 'reminders'];
    const identifier = /^[A-Za-z0-9_]+$/;
    const quote = (value) => {
        if (!identifier.test(value)) throw new Error(`Unsafe SQL identifier: ${value}`);
        return `\`${value}\``;
    };
    const rowsOf = (result) => (Array.isArray(result?.[0]) ? result[0] : Array.isArray(result) ? result : []);

    for (const table of tables) {
        if (!(await knex.schema.hasTable(table)) || !(await knex.schema.hasColumn(table, 'title'))) continue;
        const column = rowsOf(await knex.raw(
            `SELECT DATA_TYPE AS dataType, IS_NULLABLE AS isNullable
             FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'title'
             LIMIT 1`,
            [table],
        ))[0];
        if (!column) continue;
        const dataType = String(column.dataType || column.DATA_TYPE || column.datatype || '').toLowerCase();
        if (dataType === 'text' || dataType === 'mediumtext' || dataType === 'longtext') continue;

        const stats = rowsOf(await knex.raw(
            `SELECT INDEX_NAME AS indexName, COLUMN_NAME AS columnName, NON_UNIQUE AS nonUnique
             FROM information_schema.STATISTICS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME <> 'PRIMARY'
             ORDER BY INDEX_NAME, SEQ_IN_INDEX`,
            [table],
        ));
        const indexes = new Map();
        for (const stat of stats) {
            const name = String(stat.indexName || stat.INDEX_NAME || '');
            if (!indexes.has(name)) indexes.set(name, []);
            indexes.get(name).push(stat);
        }
        const touching = [...indexes.entries()].filter(([, cols]) =>
            cols.some((col) => String(col.columnName || col.COLUMN_NAME || '').toLowerCase() === 'title'),
        );
        for (const [indexName] of touching) {
            await knex.raw(`ALTER TABLE ${quote(table)} DROP INDEX ${quote(indexName)}`);
        }
        const nullable = String(column.isNullable || column.IS_NULLABLE || column.isnullable || '').toUpperCase() === 'YES';
        await knex.raw(`ALTER TABLE ${quote(table)} MODIFY title TEXT ${nullable ? 'NULL' : 'NOT NULL'}`);
        for (const [indexName, cols] of touching) {
            const parts = cols.map((col) => {
                const name = String(col.columnName || col.COLUMN_NAME || '');
                return name.toLowerCase() === 'title' ? '`title`(191)' : quote(name);
            });
            const kind = Number(cols[0]?.nonUnique ?? cols[0]?.NON_UNIQUE) === 0 ? 'UNIQUE INDEX' : 'INDEX';
            await knex.raw(`CREATE ${kind} ${quote(indexName)} ON ${quote(table)} (${parts.join(', ')})`);
        }
    }
}

exports.up = async function up(knex) {
    await widenContentTitles(knex);
};

exports.down = async function down() {};
