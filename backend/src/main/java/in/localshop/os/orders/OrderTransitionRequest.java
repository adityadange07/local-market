package in.localshop.os.orders;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record OrderTransitionRequest(@NotNull OrderStatus targetStatus,
        @PositiveOrZero long expectedVersion, @Size(max = 240) String note) { }
