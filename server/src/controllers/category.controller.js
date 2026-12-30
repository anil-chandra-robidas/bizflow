import {
  createCategory,
  deleteCategory,
  getCategoryDetails,
  listCategories,
  updateCategory,
} from '../services/category.service.js';

export async function fetchCategories(req, res, next) {
  try {
    const data = await listCategories(req.companyId, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function fetchCategoryById(req, res, next) {
  try {
    const category = await getCategoryDetails(req.companyId, Number(req.params.id));
    res.status(200).json({ success: true, data: { category } });
  } catch (error) {
    next(error);
  }
}

export async function createCategoryHandler(req, res, next) {
  try {
    const category = await createCategory(req.companyId, req.auth.userId, req.body, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({
      success: true,
      message: 'Category created successfully.',
      data: { category },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateCategoryHandler(req, res, next) {
  try {
    const category = await updateCategory(
      req.companyId,
      req.auth.userId,
      Number(req.params.id),
      req.body,
      {
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    res.status(200).json({
      success: true,
      message: 'Category updated successfully.',
      data: { category },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteCategoryHandler(req, res, next) {
  try {
    const deleted = await deleteCategory(
      req.companyId,
      req.auth.userId,
      Number(req.params.id),
      {
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    res.status(200).json({
      success: true,
      message: 'Category archived successfully.',
      data: { category: deleted },
    });
  } catch (error) {
    next(error);
  }
}
