package in.localshop.os.identity;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** Local-only OTP delivery adapter. Never activate this profile in a deployed environment. */
@Component
@Profile({"local", "dev"})
public class LocalDevelopmentSmsProvider implements SmsProvider {

    private static final System.Logger LOGGER = System.getLogger(LocalDevelopmentSmsProvider.class.getName());

    @Override
    public void sendOtp(String phoneE164, OtpPurpose purpose, String code) {
        LOGGER.log(System.Logger.Level.INFO, "LOCAL DEVELOPMENT OTP for {0}: {1}", purpose, code);
    }
}
