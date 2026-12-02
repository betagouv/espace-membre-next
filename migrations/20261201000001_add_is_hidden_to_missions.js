// Une mission masquee n'apparait plus sur la fiche membre de l'espace-membre,
// sauf pour la personne, les admins et les equipes d'incubateur.
exports.up = async function (knex) {
  await knex.schema.alterTable("missions", (table) => {
    table.boolean("is_hidden").notNullable().defaultTo(false);
  });
};

exports.down = async function (knex) {
  await knex.schema.alterTable("missions", (table) => {
    table.dropColumn("is_hidden");
  });
};
