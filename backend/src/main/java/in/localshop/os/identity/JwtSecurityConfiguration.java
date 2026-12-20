package in.localshop.os.identity;

import java.util.Base64;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.KeyUse;
import com.nimbusds.jose.jwk.OctetSequenceKey;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.proc.SecurityContext;
import in.localshop.os.common.error.ApiError;
import in.localshop.os.common.error.ApiErrorCode;
import in.localshop.os.common.web.TraceIdFilter;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.web.SecurityFilterChain;

@Configuration(proxyBeanMethods = false)
@EnableMethodSecurity
public class JwtSecurityConfiguration {

    @Bean
    SecretKey jwtSigningKey(@Value("${localshop.security.jwt.signing-secret}") String encodedSecret) {
        try {
            byte[] key = Base64.getDecoder().decode(encodedSecret);
            if (key.length < 32) {
                throw new IllegalArgumentException("JWT signing key must contain at least 32 bytes.");
            }
            return new SecretKeySpec(key, "HmacSHA256");
        } catch (IllegalArgumentException exception) {
            throw new IllegalStateException("JWT_SIGNING_SECRET must be Base64 encoding of at least 32 random bytes.", exception);
        }
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKey jwtSigningKey) {
        OctetSequenceKey jwk = new OctetSequenceKey.Builder(jwtSigningKey)
                .keyUse(KeyUse.SIGNATURE)
                .algorithm(JWSAlgorithm.HS256)
                .build();
        JWKSource<SecurityContext> source = new ImmutableJWKSet<>(new JWKSet(jwk));
        return new NimbusJwtEncoder(source);
    }

    @Bean
    JwtDecoder jwtDecoder(
            SecretKey jwtSigningKey,
            @Value("${localshop.security.jwt.issuer}") String issuer,
            @Value("${localshop.security.jwt.audience}") String audience) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(jwtSigningKey)
                .macAlgorithm(MacAlgorithm.HS256)
                .build();
        OAuth2TokenValidator<Jwt> audienceValidator = jwt -> jwt.getAudience().contains(audience)
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(
                        new OAuth2Error("invalid_token", "JWT audience is not accepted.", null));
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(issuer), audienceValidator));
        return decoder;
    }

    @Bean
    SecurityFilterChain apiSecurityFilterChain(HttpSecurity http, ObjectMapper objectMapper) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(authorize -> authorize
                        .requestMatchers("/api/v1/subscriptions/webhooks/razorpay",
                                "/api/v1/auth/otp/**", "/api/v1/auth/tokens/refresh",
                                "/api/v1/auth/tokens/revoke",
                                "/api/v1/auth/local-account",
                                "/actuator/health", "/actuator/health/**", "/v3/api-docs/**",
                                "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        .requestMatchers("/api/v1/auth/tokens/revoke-device",
                                "/api/v1/auth/admin/mfa/**", "/api/v1/seller/applications/**",
                                "/api/v1/customer/**",
                                "/api/v1/seller/tenants/*/store", "/api/v1/seller/tenants/*/store/**",
                                "/api/v1/seller/tenants/*/products", "/api/v1/seller/tenants/*/products/**",
                                "/api/v1/seller/tenants/*/variants/**",
                                "/api/v1/seller/tenants/*/orders/**",
                                "/api/v1/seller/tenants/*/notifications/**",
                                "/api/v1/seller/tenants/*/members/**",
                                "/api/v1/seller/tenants/*/reports/**",
                                "/api/v1/admin/shop-applications/**", "/api/v1/admin/subscription-plans/**",
                                "/api/v1/admin/subscription-invoices/**", "/api/v1/admin/subscription-payments/**",
                                "/api/v1/admin/audit-logs/**",
                                "/api/v1/admin/categories/**",
                                "/api/v1/admin/customers/**",
                                "/api/v1/admin/analytics/**",
                                "/api/v1/admin/support-tickets/**",
                                "/api/v1/subscriptions/**").authenticated()
                        .requestMatchers("/api/v1/marketplace/shops/**", "/api/v1/marketplace/categories",
                                "/api/v1/marketplace/products/search")
                        .permitAll()
                        .anyRequest().denyAll())
                .oauth2ResourceServer(resourceServer -> resourceServer.jwt(Customizer.withDefaults()))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint((request, response, exception) -> writeError(
                                objectMapper, request, response, HttpStatus.UNAUTHORIZED,
                                ApiErrorCode.UNAUTHORIZED, "Authentication is required."))
                        .accessDeniedHandler((request, response, exception) -> writeError(
                                objectMapper, request, response, HttpStatus.FORBIDDEN,
                                ApiErrorCode.FORBIDDEN, "You do not have permission to perform this action.")));
        return http.build();
    }

    private static void writeError(
            ObjectMapper objectMapper,
            HttpServletRequest request,
            HttpServletResponse response,
            HttpStatus status,
            ApiErrorCode code,
            String message) throws java.io.IOException {
        Object traceId = request.getAttribute(TraceIdFilter.REQUEST_ATTRIBUTE);
        String id = traceId instanceof String value ? value : java.util.UUID.randomUUID().toString();
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        objectMapper.writeValue(response.getOutputStream(), new ApiError(code.name(), message, java.util.Map.of(), id));
    }
}
