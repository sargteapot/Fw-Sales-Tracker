package nz.co.fordwalls.salestracker;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.atomic.AtomicBoolean;

/** Native-only GitHub release updater; the ledger WebView remains network-blocked. */
final class AppUpdater {
    private static final String REPO="sargteapot/Fw-Sales-Tracker";
    private static final long LIMIT=100L*1024*1024, DAY=24L*60*60*1000;
    private final Activity activity;
    private final SharedPreferences prefs;
    private final Runnable backup;
    private final AtomicBoolean busy=new AtomicBoolean();
    private File pending;
    AppUpdater(Activity activity,Runnable backup){
        this.activity=activity;this.backup=backup;
        prefs=activity.getSharedPreferences("fw_update_settings",0);
    }
    boolean automatic(){return prefs.getBoolean("automatic",true);}
    void setAutomatic(boolean value){prefs.edit().putBoolean("automatic",value).apply();}
    void startup(){
        long elapsed=System.currentTimeMillis()-prefs.getLong("lastCheck",0);
        if(automatic()&&(elapsed>=DAY||elapsed<0))check(false);
    }
    void settings(){
        new AlertDialog.Builder(activity).setTitle("App updates")
            .setMessage("Installed: "+installedVersion()+"\nAutomatic checks: "+(automatic()?"On":"Off")+"\nSigned GitHub releases only. Your sales records are not sent to GitHub.")
            .setPositiveButton("Check now",(d,w)->check(true))
            .setNeutralButton(automatic()?"Turn automatic off":"Turn automatic on",(d,w)->{setAutomatic(!automatic());settings();})
            .setNegativeButton("Close",null).show();
    }
    private String installedVersion(){
        try{return activity.getPackageManager().getPackageInfo(activity.getPackageName(),0).versionName;}catch(Exception e){return "Unknown";}
    }
    @SuppressWarnings("deprecation")
    private static long code(PackageInfo p){return Build.VERSION.SDK_INT>=28?p.getLongVersionCode():p.versionCode;}
    @SuppressWarnings("deprecation")
    private static Set<String> signatures(PackageInfo p){
        Signature[] array=Build.VERSION.SDK_INT>=28?(p.signingInfo==null?null:p.signingInfo.getApkContentsSigners()):p.signatures;
        Set<String> result=new HashSet<>();if(array!=null)for(Signature s:array)result.add(s.toCharsString());return result;
    }
    private static int flags(){return Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;}
    private static boolean allowed(URL u){
        String h=u.getHost().toLowerCase(Locale.ROOT);
        return "https".equals(u.getProtocol())&&u.getUserInfo()==null&&(u.getPort()==-1||u.getPort()==443)&&
            (h.equals("api.github.com")||h.equals("github.com")||h.equals("release-assets.githubusercontent.com")||h.equals("objects.githubusercontent.com")||h.equals("github-releases.githubusercontent.com"));
    }
    private static HttpURLConnection connect(String raw) throws Exception {
        URL url=new URL(raw);
        for(int i=0;i<6;i++){
            if(!allowed(url))throw new IOException("Untrusted update URL");
            HttpURLConnection c=(HttpURLConnection)url.openConnection();
            c.setInstanceFollowRedirects(false);c.setConnectTimeout(15000);c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent","FW-Sales-Tracker-Updater");c.setRequestProperty("Accept","application/vnd.github+json");
            int status=c.getResponseCode();
            if(status>=300&&status<400){
                String next=c.getHeaderField("Location");c.disconnect();if(next==null)throw new IOException("Missing redirect");url=new URL(url,next);continue;
            }
            if(status!=200){c.disconnect();throw new IOException("GitHub returned HTTP "+status);}
            return c;
        }
        throw new IOException("Too many redirects");
    }
    private static byte[] readLimited(InputStream in,int limit)throws IOException{
        try(InputStream src=in;ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] b=new byte[8192];int n;
            while((n=src.read(b))!=-1){if(out.size()+n>limit)throw new IOException("Release metadata too large");out.write(b,0,n);}
            return out.toByteArray();
        }
    }
    private static final class Release {
        long code,size;String version,url,digest;
        Release(long c,long s,String v,String u,String d){code=c;size=s;version=v;url=u;digest=d;}
    }
    private Release latest()throws Exception{
        long current=code(activity.getPackageManager().getPackageInfo(activity.getPackageName(),0));
        HttpURLConnection c=connect("https://api.github.com/repos/"+REPO+"/releases?per_page=30");
        try{
            JSONArray list=new JSONArray(new String(readLimited(c.getInputStream(),2*1024*1024),StandardCharsets.UTF_8));
            Release best=null;
            for(int i=0;i<list.length();i++){
                JSONObject r=list.getJSONObject(i);if(r.optBoolean("draft")||r.optBoolean("prerelease"))continue;
                JSONArray assets=r.getJSONArray("assets");
                for(int j=0;j<assets.length();j++){
                    JSONObject a=assets.getJSONObject(j);String name=a.optString("name");
                    if(!name.matches("FW-Sales-Tracker-[0-9]+\\.apk"))continue;
                    long next;try{next=Long.parseLong(name.substring("FW-Sales-Tracker-".length(),name.length()-4));}catch(NumberFormatException e){continue;}
                    String u=a.optString("browser_download_url"),d=a.optString("digest");long size=a.optLong("size");
                    if(next<=current||size<=0||size>LIMIT||!u.startsWith("https://github.com/"+REPO+"/releases/download/")||!d.matches("sha256:[a-fA-F0-9]{64}"))continue;
                    if(best==null||next>best.code)best=new Release(next,size,r.optString("tag_name"),u,d);
                }
            }
            return best;
        }finally{c.disconnect();}
    }
    private void ui(Runnable r){activity.runOnUiThread(()->{if(!activity.isFinishing()&&!activity.isDestroyed())r.run();});}
    private void message(String text){ui(()->Toast.makeText(activity,text,Toast.LENGTH_LONG).show());}
    void check(boolean manual){
        if(!busy.compareAndSet(false,true)){if(manual)message("Update check already running");return;}
        prefs.edit().putLong("lastCheck",System.currentTimeMillis()).apply();
        if(manual)message("Checking signed releases…");
        new Thread(()->{
            try{
                Release r=latest();
                if(r==null){if(manual)message("No newer signed release found.");return;}
                ui(()->new AlertDialog.Builder(activity).setTitle("FW Sales Tracker update")
                    .setMessage("Installed: "+installedVersion()+"\nAvailable: "+r.version+"\n\nDownload and verify the signed APK? Existing data is retained only for a matching signing key. Export a Drive backup before updating.")
                    .setPositiveButton("Download",(d,w)->download(r)).setNegativeButton("Later",null).show());
            }catch(Exception e){if(manual)message("Update check failed: "+e.getMessage());}
            finally{busy.set(false);}
        },"fw-update-check").start();
    }
    private void download(Release r){
        if(!busy.compareAndSet(false,true)){message("Updater busy");return;}
        message("Downloading and verifying update…");
        new Thread(()->{
            File file=null;
            try{
                File dir=new File(activity.getCacheDir(),"updates");
                if(!dir.exists()&&!dir.mkdirs())throw new IOException("Cannot create update folder");
                file=new File(dir,"FW-Sales-Tracker-"+r.code+".apk");
                HttpURLConnection c=connect(r.url);
                MessageDigest md=MessageDigest.getInstance("SHA-256");
                long total=0;
                try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(file)){
                    byte[] buf=new byte[65536];int n;
                    while((n=in.read(buf))!=-1){total+=n;if(total>LIMIT||total>r.size)throw new IOException("Unexpected download size");md.update(buf,0,n);out.write(buf,0,n);}
                    out.getFD().sync();
                }finally{c.disconnect();}
                if(total!=r.size)throw new IOException("Incomplete APK");
                StringBuilder hash=new StringBuilder("sha256:");for(byte b:md.digest())hash.append(String.format(Locale.ROOT,"%02x",b&255));
                if(!hash.toString().equalsIgnoreCase(r.digest))throw new IOException("APK checksum mismatch");
                PackageManager pm=activity.getPackageManager();
                PackageInfo installed=pm.getPackageInfo(activity.getPackageName(),flags());
                PackageInfo candidate=pm.getPackageArchiveInfo(file.getAbsolutePath(),flags());
                if(candidate==null||!activity.getPackageName().equals(candidate.packageName)||code(candidate)!=r.code||code(candidate)<=code(installed))throw new IOException("Wrong app or version");
                Set<String> trusted=signatures(installed);
                if(trusted.isEmpty()||!trusted.equals(signatures(candidate)))throw new IOException("Signing certificate differs. Export a backup; do not uninstall until it is verified.");
                File verified=file;ui(()->{
                    pending=verified;
                    new AlertDialog.Builder(activity).setTitle("Verified update ready")
                        .setMessage("APK checksum, package, newer version and signing certificate match. A local recovery copy will be made before launching Android's installer. Make sure your external backup is current.")
                        .setPositiveButton("Install",(d,w)->install()).setNegativeButton("Later",null).show();
                });
            }catch(Exception e){if(file!=null)file.delete();message("Update rejected: "+e.getMessage());}
            finally{busy.set(false);}
        },"fw-update-download").start();
    }
    private void install(){
        try{
            if(pending==null||!pending.isFile())throw new IOException("Download the update again");
            if(!activity.getPackageManager().canRequestPackageInstalls()){
                new AlertDialog.Builder(activity).setTitle("Android install permission")
                  .setMessage("Allow installation from FW Sales Tracker in Android settings, then return and tap Install again.")
                  .setPositiveButton("Open settings",(d,w)->{
                    try{activity.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+activity.getPackageName())),51);}catch(Exception e){message(e.getMessage());}
                  }).setNegativeButton("Cancel",null).show();return;
            }
            backup.run();
            Uri uri=FileProvider.getUriForFile(activity,activity.getPackageName()+".updates",pending);
            Intent intent=new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            activity.startActivity(intent);
        }catch(Exception e){message("Cannot install: "+e.getMessage());}
    }
    void onPermissionResult(){
        if(pending!=null&&activity.getPackageManager().canRequestPackageInstalls())
            new AlertDialog.Builder(activity).setTitle("Install verified update?").setPositiveButton("Install",(d,w)->install()).setNegativeButton("Cancel",null).show();
    }
}
