package com.madridtvshow.madridnews;

/** Native Hy-MT3 translation engine (llama.cpp) */
final class Hy {
    interface Sink { void accept(byte[] utf8); }

    static boolean ready;

    static void start(String nativeLibDir) {
        if (ready) return;
        System.loadLibrary("madridnews");
        init(nativeLibDir);
        ready = true;
    }

    static native void init(String nativeLibDir);
    static native int load(String modelPath);
    static native int translate(String prompt, int maxNewTokens, Sink sink);
    static native void stop();
    static native void unload();
    static native boolean isLoaded();
}
