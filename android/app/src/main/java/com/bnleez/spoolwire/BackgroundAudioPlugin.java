package com.bnleez.spoolwire;

import android.content.Context;
import android.content.Intent;
import android.util.Log;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "BackgroundAudio")
public class BackgroundAudioPlugin extends Plugin {
    private static final String TAG = "SpoolwireBgAudio";

    @PluginMethod
    public void start(PluginCall call) {
        String title = call.getString("title", "Spoolwire");
        String subtitle = call.getString("subtitle", "Playing podcast");
        Context context = getContext();
        try {
            Intent intent = new Intent(context, MediaPlaybackService.class);
            intent.setAction(MediaPlaybackService.ACTION_START);
            intent.putExtra(MediaPlaybackService.EXTRA_TITLE, title);
            intent.putExtra(MediaPlaybackService.EXTRA_SUBTITLE, subtitle);
            ContextCompat.startForegroundService(context, intent);
            call.resolve();
        } catch (Exception err) {
            Log.w(TAG, "Unable to start MediaPlaybackService: " + err.getMessage());
            call.resolve();
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context context = getContext();
        try {
            Intent intent = new Intent(context, MediaPlaybackService.class);
            intent.setAction(MediaPlaybackService.ACTION_STOP);
            context.startService(intent);
        } catch (Exception err) {
            Log.w(TAG, "Unable to stop MediaPlaybackService: " + err.getMessage());
        }
        call.resolve();
    }
}
