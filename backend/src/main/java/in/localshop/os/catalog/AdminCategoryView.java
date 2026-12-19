package in.localshop.os.catalog;

import java.util.UUID;

public record AdminCategoryView(
        UUID id,
        UUID parentId,
        String name,
        String slug,
        String description,
        int sortOrder,
        boolean active) { }
