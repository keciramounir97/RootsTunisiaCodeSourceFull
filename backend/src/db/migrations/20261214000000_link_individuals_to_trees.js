// Keep independently created people unlinked. Some installations already
// have these fields from earlier manual schema upgrades.
exports.up = async function (knex) {
  const columns = await knex('individuals').columnInfo();
  const fields = ['gedcom_id', 'first_name', 'last_name', 'birth_date'];
  if (columns.tree_id && fields.every(name => columns[name])) return;
  await knex.schema.alterTable('individuals', table => {
    if (!columns.tree_id) table.integer('tree_id').unsigned().nullable().index();
    for (const name of fields) {
      if (!columns[name]) table.string(name, 255).nullable();
    }
  });
};

// Earlier releases also use these columns. Preserve existing person data.
exports.down = async function () {};
