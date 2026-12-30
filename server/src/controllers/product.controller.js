import {
  createProduct,
  deleteProduct,
  exportProductsCsv,
  getProductDetails,
  listProducts,
  updateProduct,
} from '../services/product.service.js';

export async function fetchProducts(req, res, next) {
  try {
    const data = await listProducts(req.companyId, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function exportProductsHandler(req, res, next) {
  try {
    const csv = await exportProductsCsv(req.companyId, req.query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bizflow-products.csv"');
    res.status(200).send(csv);
  } catch (error) {
    next(error);
  }
}

export async function fetchProductById(req, res, next) {
  try {
    const data = await getProductDetails(req.companyId, Number(req.params.id));
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function createProductHandler(req, res, next) {
  try {
    const product = await createProduct(req.companyId, req.auth.userId, req.body, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({
      success: true,
      message: 'Product created successfully.',
      data: { product },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProductHandler(req, res, next) {
  try {
    const product = await updateProduct(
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
      message: 'Product updated successfully.',
      data: { product },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteProductHandler(req, res, next) {
  try {
    const deleted = await deleteProduct(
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
      message: 'Product archived successfully.',
      data: { product: deleted },
    });
  } catch (error) {
    next(error);
  }
}
