package in.localshop.os.notifications;

import java.nio.ByteBuffer;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class DeviceTokenCipher {
    private final byte[] key;private final SecureRandom random=new SecureRandom();
    public DeviceTokenCipher(@Value("${localshop.notifications.device-token-key:}") String encoded){
        byte[] parsed;
        try{parsed=encoded.isBlank()?new byte[0]:Base64.getDecoder().decode(encoded);}catch(IllegalArgumentException e){throw new IllegalStateException("DEVICE_TOKEN_ENCRYPTION_KEY must be Base64.",e);}
        if(parsed.length!=0&&parsed.length!=32)throw new IllegalStateException("DEVICE_TOKEN_ENCRYPTION_KEY must decode to 32 bytes.");key=parsed;
    }
    public byte[] encrypt(String value){
        if(key.length!=32)throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Device token storage is not configured.");
        try{byte[] iv=new byte[12];random.nextBytes(iv);Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,iv));byte[] encrypted=c.doFinal(value.getBytes(java.nio.charset.StandardCharsets.UTF_8));return ByteBuffer.allocate(iv.length+encrypted.length).put(iv).put(encrypted).array();}
        catch(Exception e){throw new IllegalStateException("Device token encryption failed.",e);}
    }
    public String decrypt(byte[] value){
        if(key.length!=32)throw new IllegalStateException("Device token decryption key is not configured.");
        try{ByteBuffer input=ByteBuffer.wrap(value);byte[] iv=new byte[12];input.get(iv);byte[] encrypted=new byte[input.remaining()];input.get(encrypted);Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,iv));return new String(c.doFinal(encrypted),java.nio.charset.StandardCharsets.UTF_8);}
        catch(Exception e){throw new IllegalStateException("Device token decryption failed.",e);}
    }
}
