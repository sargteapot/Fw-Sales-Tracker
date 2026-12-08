package nz.co.fordwalls.salestracker;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.graphics.Color;
import android.util.AtomicFile;
import android.webkit.*;
import android.widget.Toast;
import android.view.View;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private WebView web;
    private AtomicFile data, previous;
    private static final int EXPORT=41, IMPORT=42, LIMIT=10*1024*1024;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        data = new AtomicFile(new File(getFilesDir(), "ledger.json"));
        previous = new AtomicFile(new File(getFilesDir(), "previous.json"));
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(16,25,35));
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(16,25,35));
        root.addView(web, new FrameLayout.LayoutParams(-1,-1));
        root.setOnApplyWindowInsetsListener((v,insets)->{
            if(android.os.Build.VERSION.SDK_INT>=30){
                android.graphics.Insets i=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(i.left,i.top,i.right,i.bottom);
            } else { v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom()); }
            return insets;
        });
        getWindow().setStatusBarColor(Color.rgb(16,25,35));
        getWindow().setNavigationBarColor(Color.rgb(16,25,35));
        getWindow().getDecorView().setSystemUiVisibility(0);
        setContentView(root);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowContentAccess(false);
        s.setAllowFileAccess(false);
        s.setBlockNetworkLoads(true);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r){return true;}
        });
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(),"Native");
        web.loadUrl("file:///android_asset/index.html");
    }
    private String read(InputStream in) throws IOException {
        try(InputStream stream=in; ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[8192]; int n;
            while((n=stream.read(buf))!=-1){if(out.size()+n>LIMIT)throw new IOException("File exceeds 10 MB");out.write(buf,0,n);}
            return out.toString("UTF-8");
        }
    }
    private String load(AtomicFile f) throws IOException {
        if(!f.getBaseFile().exists()&&!new File(f.getBaseFile().getPath()+".bak").exists())return "";
        return read(f.openRead());
    }
    private void write(AtomicFile f,String value) throws IOException {
        FileOutputStream out=f.startWrite();
        try{out.write(value.getBytes(StandardCharsets.UTF_8));f.finishWrite(out);}
        catch(Exception e){f.failWrite(out);throw new IOException(e);}
    }
    private void notifyUser(String msg){runOnUiThread(()->Toast.makeText(this,msg,Toast.LENGTH_LONG).show());}
    private class Bridge {
        @JavascriptInterface public String load(){try{return MainActivity.this.load(data);}catch(Exception e){return "!ERROR! "+e.getMessage();}}
        @JavascriptInterface public synchronized String save(String value){
            try{
                if(value.getBytes(StandardCharsets.UTF_8).length>LIMIT)throw new IOException("Ledger too large");
                new JSONObject(value);
                String old=MainActivity.this.load(data);
                if(!old.isEmpty())write(previous,old);
                write(data,value);
                return "OK";
            }catch(Exception e){return "Save failed: "+e.getMessage();}
        }
        @JavascriptInterface public void exportBackup(){
            runOnUiThread(()->{
                Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json").addCategory(Intent.CATEGORY_OPENABLE);
                i.putExtra(Intent.EXTRA_TITLE,"FW-Sales-Tracker-backup.json");startActivityForResult(i,EXPORT);
            });
        }
        @JavascriptInterface public void importBackup(){
            runOnUiThread(()->startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE),IMPORT));
        }
        @JavascriptInterface public void previousBackup(){
            try{String value=MainActivity.this.load(previous);if(value.isEmpty()){notifyUser("No previous recovery copy");return;}deliver(value);}
            catch(Exception e){notifyUser(e.getMessage());}
        }
    }
    private void deliver(String value){runOnUiThread(()->web.evaluateJavascript("window.receiveBackup("+JSONObject.quote(value)+")",null));}
    @Override protected void onActivityResult(int request,int result,Intent intent){
        super.onActivityResult(request,result,intent);
        if(result!=RESULT_OK||intent==null||intent.getData()==null)return;
        try{
            if(request==EXPORT){
                String value=load(data);
                if(value.isEmpty())throw new IOException("No saved ledger yet");
                try(OutputStream out=getContentResolver().openOutputStream(intent.getData(),"wt")){
                    if(out==null)throw new IOException("Cannot open destination");
                    out.write(value.getBytes(StandardCharsets.UTF_8));
                }
                notifyUser("Backup exported");
            }else if(request==IMPORT)deliver(read(getContentResolver().openInputStream(intent.getData())));
        }catch(Exception e){notifyUser("File operation failed: "+e.getMessage());}
    }
}
