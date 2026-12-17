'use strict';
const getGradient = require("./helpers/getGradient");
const registerPriceSync = require("./helpers/registerPriceSync");

async function updateEditLayout(ctService, uid, transform) {
  const contentType = ctService.findContentType(uid);
  if (!contentType) return;

  const configuration = await ctService.findConfiguration(contentType);
  const edit = configuration?.layouts?.edit;
  if (!Array.isArray(edit)) return;

  const nextEdit = transform(edit);
  if (nextEdit && JSON.stringify(nextEdit) !== JSON.stringify(edit)) {
    await ctService.updateConfiguration(contentType, {
      ...configuration,
      layouts: {
        ...configuration.layouts,
        edit: nextEdit,
      },
    });
  }
}

module.exports = {
  /**
   * An asynchronous register function that runs before
   * your application is initialized.
   *
   * This gives you an opportunity to extend code.
   */
  async register({ strapi }) {
    await registerPriceSync(strapi);
    strapi.documents.use(async (context, next) => {
      const uids = ['api::category.category', 'api::service.service', 'api::problem.problem'];
      
      if (uids.includes(context.uid) && ['create', 'update'].includes(context.action)) {
        const data = context.params.data;
        
        // If we have an image and need to calculate the gradient
        if (data && data.coverColor && data.coverColor.urlImage && (!data.coverColor.gradientStart || !data.coverColor.gradientEnd)) {
           const gradient = await getGradient(data.coverColor.urlImage);
           context.params.data.coverColor.gradientStart = gradient.gradientStart;
           context.params.data.coverColor.gradientEnd = gradient.gradientEnd;
        }
      }
      return next();
    });
  },

  /**
   * An asynchronous bootstrap function that runs before
   * your application gets started.
   *
   * This gives you an opportunity to set up your data model,
   * run jobs, or perform some special logic.
   */
  async bootstrap({ strapi }) {
    const ctService = strapi.plugin('content-manager')?.service('content-types');
    if (!ctService) return;

    await updateEditLayout(ctService, 'api::main-page.main-page', (edit) => {
      const flatFields = edit.flat();
      const titleField = flatFields.find((field) => field.name === 'clinicIntroTitle');
      const introField = flatFields.find((field) => field.name === 'clinicIntro');
      if (!titleField || !introField) return null;

      const grouped = new Set(['clinicIntroTitle', 'clinicIntro']);
      const nextEdit = [];
      let inserted = false;

      for (const row of edit) {
        const hasIntro = row.some((field) => field.name === 'clinicIntro');
        const remaining = row.filter((field) => !grouped.has(field.name));
        if (remaining.length > 0) {
          nextEdit.push(remaining);
        }
        if (hasIntro && !inserted) {
          nextEdit.push([{ ...titleField, size: 12 }]);
          nextEdit.push([{ ...introField }]);
          inserted = true;
        }
      }

      return nextEdit;
    });

    await updateEditLayout(ctService, 'api::service.service', (edit) => {
      const flatFields = edit.flat();
      const faqField = flatFields.find((field) => field.name === 'faq');
      if (!faqField || !flatFields.some((field) => field.name === 'video')) return null;

      const nextEdit = [];
      for (const row of edit) {
        const remaining = row.filter((field) => field.name !== 'faq');
        if (remaining.length > 0) {
          nextEdit.push(remaining);
        }
        if (row.some((field) => field.name === 'video')) {
          nextEdit.push([{ ...faqField }]);
        }
      }

      return nextEdit;
    });
  },
};