#pragma once
#ifndef SMART_SOIL_OFFLINE_LOGGER_H
#define SMART_SOIL_OFFLINE_LOGGER_H

#include <Arduino.h>
#include <HTTPClient.h>
#include <LittleFS.h>
#include <Preferences.h>
#include <WiFiClientSecure.h>
#include <cJSON.h>
#include "trust_roots.h"

/**
 * ============================================================================
 * MODULE       : offline_logger.h
 * PROJECT      : Smart Soil Monitoring IoT — ESP32-S3 N16R8 Modular Firmware
 * DESCRIPTION  : Penyimpanan Antrean Telemetri Offline (JSON Lines) di memori
 *                LittleFS 3.375 MiB serta mekanisme Auto-Sync bertahap ketika
 *                koneksi Modem 4G LTE kembali tersedia.
 *
 * STORAGE SPECIFICATIONS:
 * - Filesystem : LittleFS pada partisi Flash 16MB ESP32-S3 N16R8
 * - Queue File : /offline_queue.jsonl (maksimum 2000 paket JSON berstempel UTC)
 * ============================================================================
 */

class OfflineTelemetryLogger {
private:
  const char* queue="/offline_queue.jsonl";
  const char* batch="/offline_batch.jsonl";
  Preferences state;
  bool ready=false;
  size_t pending=0;
  size_t count(const char* path, size_t offset){
    if(!LittleFS.exists(path))return 0;
    File f=LittleFS.open(path,FILE_READ);
    if(!f || !f.seek(offset))return 0;
    size_t n=0;
    while(f.available()) if(f.read()=='\n')n++;
    return n;
  }
public:
  bool begin(){
    if(!LittleFS.begin(false) || !state.begin("soil_queue",false)){
      Serial.println("LittleFS unavailable; automatic format disabled");return false;
    }
    ready=true;
    pending=count(queue,0)+count(batch,state.getUInt("cursor",0));
    return true;
  }
  size_t countPending()const{return pending;}
  bool enqueue(const String& body){
    if(!ready || pending>=2000)return false;
    File f=LittleFS.open(queue,FILE_APPEND);
    if(!f)return false;
    size_t written=f.println(body);f.flush();f.close();
    if(written!=body.length()+2)return false;
    pending++;return true;
  }
  int flushBatch(const String& endpoint,const char* key,int limit,const String& boot){
    if(!ready || !pending || time(nullptr)<1700000000)return 0;
    if(!LittleFS.exists(batch)){
      if(!state.putUInt("cursor",0) || !LittleFS.rename(queue,batch))return 0;
    }
    File f=LittleFS.open(batch,FILE_READ);
    if(!f || !f.seek(state.getUInt("cursor",0)))return 0;
    int n=0;
    while(f.available() && n<limit){
      String line=f.readStringUntil('\n');line.trim();
      bool quarantine=false;
      cJSON* row=cJSON_Parse(line.c_str());
      if(!row)quarantine=true;
      else if(!cJSON_GetObjectItem(row,"timestamp")){
        const char* session=cJSON_GetStringValue(cJSON_GetObjectItem(row,"boot_id"));
        cJSON* uptime=cJSON_GetObjectItem(row,"uptime_seconds");
        if(session && boot==session && cJSON_IsNumber(uptime)){
          time_t then=time(nullptr)-esp_timer_get_time()/1000000+(time_t)uptime->valuedouble;
          struct tm utc;gmtime_r(&then,&utc);char stamp[28];
          strftime(stamp,sizeof(stamp),"%Y-%m-%dT%H:%M:%SZ",&utc);
          line=String("{\"timestamp\":\"")+stamp+"\","+line.substring(1);
        }else quarantine=true;
      }
      cJSON_Delete(row);
      if(!quarantine){
        WiFiClientSecure client;client.setCACert(SOIL_ROOTS);
        HTTPClient http;http.setTimeout(6000);
        if(!http.begin(client,endpoint))break;
        http.addHeader("Content-Type","application/json");
        http.addHeader("X-API-Key",key);
        http.addHeader("X-Offline-Sync","1");
        int code=http.POST(line);http.end();
        if(code==400 || code==422)quarantine=true;
        else if(code<200 || code>=300)break;
      }
      if(quarantine){
        File archive=LittleFS.open("/offline_review.jsonl",FILE_APPEND);
        if(!archive || archive.println(line)!=line.length()+2)break;
        archive.close();
      }
      if(!state.putUInt("cursor",f.position()))break;
      if(pending)pending--;
      n++;
    }
    bool done=!f.available();f.close();
    if(done && LittleFS.remove(batch))state.putUInt("cursor",0);
    return n;
  }
};
#endif
