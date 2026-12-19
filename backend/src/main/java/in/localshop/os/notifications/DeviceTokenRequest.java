package in.localshop.os.notifications;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record DeviceTokenRequest(@NotBlank @Pattern(regexp="[A-Za-z0-9_.\\-\\[\\]]{20,256}") String token,
        @NotNull DevicePlatform platform) { }
