#pragma once
#include <Update.h>
#include <mbedtls/pk.h>
#include <mbedtls/sha256.h>
#include "update_key.h"

// The signed container starts with a 256 byte RSA signature. Only the
// application image goes to the inactive partition, activated after verification.
class SignedUpdate {
  uint8_t signature[256];
  size_t n=0;
  bool active=false;
  mbedtls_sha256_context ctx;
public:
  void abort(){ if(active){ Update.abort(); mbedtls_sha256_free(&ctx); active=false; } }
  bool begin(size_t total){
    abort(); n=0;
    if(total && total<=sizeof(signature))return false;
    if(!Update.begin(total?total-sizeof(signature):UPDATE_SIZE_UNKNOWN))return false;
    active=true; mbedtls_sha256_init(&ctx);
    if(mbedtls_sha256_starts_ret(&ctx,0)){abort();return false;}
    return true;
  }
  bool write(uint8_t* buf,size_t len){
    if(!active)return false;
    size_t take=std::min(len,sizeof(signature)-n);
    memcpy(signature+n,buf,take); n+=take; buf+=take; len-=take;
    if(len && (mbedtls_sha256_update_ret(&ctx,buf,len) || Update.write(buf,len)!=len)){abort();return false;}
    return true;
  }
  bool finish(){
    if(!active || n!=sizeof(signature)){abort();return false;}
    uint8_t hash[32]; mbedtls_pk_context pk; mbedtls_pk_init(&pk);
    bool ok=!mbedtls_sha256_finish_ret(&ctx,hash)
      && !mbedtls_pk_parse_public_key(&pk,(const unsigned char*)OTA_PUBLIC_KEY,sizeof(OTA_PUBLIC_KEY))
      && !mbedtls_pk_verify(&pk,MBEDTLS_MD_SHA256,hash,sizeof(hash),signature,sizeof(signature));
    mbedtls_pk_free(&pk);
    if(!ok){abort();return false;}
    mbedtls_sha256_free(&ctx); active=false;
    return Update.end(true) && Update.isFinished();
  }
};
static SignedUpdate signedOta;
