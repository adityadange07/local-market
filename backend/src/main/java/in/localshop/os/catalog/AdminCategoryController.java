package in.localshop.os.catalog;

import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/categories")
public class AdminCategoryController {

    private final AdminCategoryService categoryService;

    public AdminCategoryController(AdminCategoryService categoryService) {
        this.categoryService = categoryService;
    }

    @GetMapping
    public List<AdminCategoryView> list() {
        return categoryService.list();
    }

    @PostMapping
    public AdminCategoryView create(@Valid @RequestBody AdminCategoryRequest request) {
        return categoryService.create(request);
    }

    @PutMapping("/{categoryId}")
    public AdminCategoryView update(@PathVariable UUID categoryId, @Valid @RequestBody AdminCategoryRequest request) {
        return categoryService.update(categoryId, request);
    }
}
